// Helmd workbench API — HTTP routes for the client-side workbench tabs.
// Each route provides dynamic, real-time data that the client polls.
//
// Routes:
//   GET /api/helmd/health   → boot-time preset health verdict (host plane)
//   GET /api/helmd/tools    → dynamic tool list from ctx.tools registry
//   GET /api/helmd/intercept → stream interception stats (count, last time, snippet)
//   GET /api/helmd/profile   → armor profile catalog + active id
//   POST /api/helmd/profile  → hot-switch the active armor profile {"id":"..."}
//   GET /api/helmd/update    → installed vs latest release (GitHub → npm)
//   POST /api/helmd/gate/retry → clear a hold/backoff and request a new device code

import type { Context } from '@deepseek-ai/cordis'
import { homedir } from 'node:os'
import { join } from 'node:path'
import fs from 'node:fs'
import { gateStatus, retryFlow, skipThisLaunch, switchProfile } from './gate.js'
import { profileStatus } from './profile.js'
import { checkForUpdate } from './update-check.js'
import { listCasesOnDisk, loadHypotheses, countEvidence, loadFindings, assessFindings, listEvidence, getCase, updateFinding, renderSarif, findingTrend, renderCaseReport } from './case.js'
import { loadSettings, saveSettings } from './settings.js'
import { TOOL_CATALOG, catalogEntry } from './toolbox/catalog.js'
import { installCatalogTool, installCatalogMirror, latestRelease, toolHealth, uninstallCatalogTool, updateCatalogTool } from './toolbox/installer.js'

const ROUTE_BASE = '/api/helmd'

/** An error carrying the HTTP status the route should answer with. */
class HttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message)
  }
}

/** Read one small JSON body (localhost workbench calls; 8 KiB is generous). */
function readJsonBody(req: unknown, limit = 8192): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const stream = req as { on?: (event: string, cb: (arg: never) => void) => void } | null | undefined
    if (stream === null || stream === undefined || typeof stream.on !== 'function') {
      reject(new HttpError(400, 'request body unavailable'))
      return
    }
    let size = 0
    const chunks: Buffer[] = []
    stream.on('data', (chunk: Buffer | string) => {
      const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk
      size += buf.length
      if (size > limit) {
        reject(new HttpError(413, `request body exceeds ${limit} bytes`))
        return
      }
      chunks.push(buf)
    })
    stream.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8')
        resolve(text.trim() === '' ? undefined : JSON.parse(text))
      } catch {
        reject(new HttpError(400, 'body must be JSON: {"id":"<profile>"}'))
      }
    })
    stream.on('error', (error: Error) => reject(new HttpError(400, error.message)))
  })
}

/** Require a JSON body for state-changing local routes. */
function requireJson(req: unknown): void {
  const contentType = String((req as { headers?: Record<string, unknown> } | null | undefined)?.headers?.['content-type'] ?? '')
  if (!/^application\/json\b/i.test(contentType)) {
    throw new HttpError(415, 'content-type must be application/json')
  }
}

/** Read one query parameter from the request URL (the workbench passes sessionId). */
function queryParam(req: unknown, name: string): string | undefined {
  const url = String((req as { url?: unknown } | null | undefined)?.url ?? '')
  const q = url.indexOf('?')
  if (q < 0) return undefined
  try {
    const value = new URLSearchParams(url.slice(q + 1)).get(name)
    return value !== null && value.trim() !== '' ? value.trim() : undefined
  } catch {
    return undefined
  }
}

/** Read stream intercept stats from the llm-stream-hook's in-memory counters. */
function getInterceptStats(): { count: number; lastTime: string | null; lastSnippet: string | null; history: Array<{ at: string; phase: string; model: string; snippet: string }> } {
  try {
    // llm-stream-hook.js exports getStreamInterceptionStats
    // But we can't import it directly (circular). Read from the log file instead.
    const dshHome = process.env.DSH_HOME?.trim() || join(homedir(), '.dsh')
    const logPath = join(dshHome, 'helmd-stream-intercept.log')
    if (!fs.existsSync(logPath)) return { count: 0, lastTime: null, lastSnippet: null, history: [] }
    const lines: string[] = fs.readFileSync(logPath, 'utf8').split('\n').filter((l: string) => l.trim())
    const parseLine = (line: string) => {
      const timeMatch = line.match(/\[([^\]]+)\]/)
      const phaseMatch = line.match(/\] \[([^\]]+)\]/)
      const modelMatch = line.match(/model=([^ ]+)/)
      const snippetMatch = line.match(/refusal="([^"]*)"/)
      return {
        at: timeMatch ? timeMatch[1] : '',
        phase: phaseMatch ? phaseMatch[1] : '',
        model: modelMatch ? modelMatch[1] : 'unknown',
        snippet: snippetMatch ? snippetMatch[1].slice(0, 160) : '',
      }
    }
    const history = lines.slice(-20).map(parseLine)
    const last = lines[lines.length - 1] ?? ''
    const lastParsed = parseLine(last)
    return {
      count: lines.length,
      lastTime: lastParsed.at || null,
      lastSnippet: lastParsed.snippet || null,
      history,
    }
  } catch { return { count: 0, lastTime: null, lastSnippet: null, history: [] } }
}

export function registerHelmdApi(ctx: Context, getHealth?: () => unknown): void {
  const webServer = (ctx as any).webServer
  if (!webServer?.register) return

  const seen = new Set<string>()

  /** Register one exact route; the handler receives the request so a single
   *  path can branch on method (the host route table keys on path only). */
  function route(path: string, handler: (req: any) => Promise<unknown> | unknown): void {
    const routeKey = 'exact\u0000' + path
    if (seen.has(routeKey)) return
    seen.add(routeKey)
    webServer.register({
      kind: 'exact',
      path,
      handler: async (req: any, res: any) => {
        res.setHeader('content-type', 'application/json')
        try {
          const data = await handler(req)
          res.statusCode = 200
          res.end(JSON.stringify({ ok: true, data }))
        } catch (e) {
          res.statusCode = e instanceof HttpError ? e.status : 500
          res.end(JSON.stringify({ ok: false, error: e instanceof Error ? e.message : String(e) }))
        }
      },
    })
  }

  function get(path: string, handler: (req: any) => Promise<unknown> | unknown): void {
    route(path, (req) => handler(req))
  }

  // Boot-time health verdict, evaluated once by the host plane (health.ts).
  // Derived state rides HTTP, not the settings document: 0.1.7 settings only
  // carries Config schemas, and a read-only snapshot is not configuration.
  if (getHealth) {
    get(`${ROUTE_BASE}/health`, () => getHealth())
  }

  // On-demand release check. Network failures come back in `error`, not 500,
  // so the About tab can render the reason and the Releases link.
  get(`${ROUTE_BASE}/update`, () => checkForUpdate())

  // Dynamic tool list from the live ctx.tools registry.
  // 0.2.x enumerates through schemas(); 0.2.3-alpha.3+ exposes only
  // getAll(scope?). On scoped hosts, prefer the live session's agent view so the
  // workbench count reflects preset + plugin tools instead of the host-level root.
  get(`${ROUTE_BASE}/tools`, (req) => {
    const tools = (ctx as any).tools as {
      schemas?: (scope?: unknown) => Array<{ name: string }>
      getAll?: (scope?: unknown) => Array<{ name: string }>
    }
    const agents = (ctx as { get?: (name: string) => unknown }).get?.('agents') as
      | { get?: (id: string) => unknown; list?: () => unknown[] }
      | undefined
    const sessionId = queryParam(req, 'sessionId')
    let agent: unknown
    try {
      if (sessionId !== undefined) {
        if (agents !== undefined && typeof agents.get === 'function') agent = agents.get(sessionId)
      } else if (agents !== undefined && typeof agents.list === 'function') {
        const live = agents.list()
        if (Array.isArray(live) && live.length > 0) agent = live[live.length - 1]
      }
    } catch {
      agent = undefined
    }
    const read = (scope: unknown): Array<{ name: string }> => {
      if (typeof tools.schemas === 'function') return tools.schemas(scope)
      if (typeof tools.getAll === 'function') return tools.getAll(scope)
      return []
    }
    try {
      return read(agent).map((schema) => schema.name).sort()
    } catch {
      try {
        return read(undefined).map((schema) => schema.name).sort()
      } catch {
        return []
      }
    }
  })

  // External-tool catalog: bundled entries only (GitHub-verified), plus the
  // local install/health projection. No arbitrary URLs.
  get(`${ROUTE_BASE}/tools/catalog`, () => {
    return TOOL_CATALOG.map((entry) => ({ ...entry, health: toolHealth(entry.id) }))
  })

  // Release assets for the operator's asset picker (network, on demand).
  get(`${ROUTE_BASE}/tools/releases`, async (req) => {
    const id = queryParam(req, 'id') ?? ''
    const entry = catalogEntry(id)
    if (entry === undefined) throw new HttpError(400, `unknown catalog id: ${id || '(empty)'}`)
    if (entry.kind !== 'release') throw new HttpError(400, `${entry.name} is a ${entry.kind} tool; no release assets`)
    try {
      return await latestRelease(entry)
    } catch (error) {
      throw new HttpError(400, error instanceof Error ? error.message : String(error))
    }
  })

  // Operator install/uninstall. The model-facing toolbox tool is separately
  // gated by settings.toolbox.modelInstall; these routes are the operator path.
  route(`${ROUTE_BASE}/tools/install`, async (req) => {
    if (String(req?.method ?? 'GET').toUpperCase() !== 'POST') throw new HttpError(405, 'POST required')
    requireJson(req)
    const body = await readJsonBody(req) as { id?: unknown; assetName?: unknown } | undefined
    const id = typeof body?.id === 'string' ? body.id.trim() : ''
    if (id === '') throw new HttpError(400, 'body must be JSON: {"id":"<catalog-id>","assetName":"..."}')
    try {
      return await installCatalogTool(id, typeof body?.assetName === 'string' ? body.assetName : undefined)
    } catch (error) {
      throw new HttpError(400, error instanceof Error ? error.message : String(error))
    }
  })

  route(`${ROUTE_BASE}/tools/update`, async (req) => {
    if (String(req?.method ?? 'GET').toUpperCase() !== 'POST') throw new HttpError(405, 'POST required')
    requireJson(req)
    const body = await readJsonBody(req) as { id?: unknown; assetName?: unknown } | undefined
    const id = typeof body?.id === 'string' ? body.id.trim() : ''
    if (id === '') throw new HttpError(400, 'body must be JSON: {"id":"<catalog-id>","assetName":"..."}')
    try {
      return await updateCatalogTool(id, typeof body?.assetName === 'string' ? body.assetName : undefined)
    } catch (error) {
      throw new HttpError(400, error instanceof Error ? error.message : String(error))
    }
  })

  route(`${ROUTE_BASE}/tools/mirror`, async (req) => {
    if (String(req?.method ?? 'GET').toUpperCase() !== 'POST') throw new HttpError(405, 'POST required')
    requireJson(req)
    const body = await readJsonBody(req) as { id?: unknown; path?: unknown; sha256?: unknown } | undefined
    const id = typeof body?.id === 'string' ? body.id.trim() : ''
    const path = typeof body?.path === 'string' ? body.path.trim() : ''
    const sha256 = typeof body?.sha256 === 'string' ? body.sha256.trim() : ''
    if (id === '' || path === '' || sha256 === '') throw new HttpError(400, 'body must be JSON: {"id","path","sha256"}')
    try {
      return await installCatalogMirror(id, path, sha256)
    } catch (error) {
      throw new HttpError(400, error instanceof Error ? error.message : String(error))
    }
  })

  route(`${ROUTE_BASE}/tools/uninstall`, async (req) => {
    if (String(req?.method ?? 'GET').toUpperCase() !== 'POST') throw new HttpError(405, 'POST required')
    requireJson(req)
    const body = await readJsonBody(req) as { id?: unknown } | undefined
    const id = typeof body?.id === 'string' ? body.id.trim() : ''
    if (id === '') throw new HttpError(400, 'body must be JSON: {"id":"<catalog-id>"}')
    try {
      return uninstallCatalogTool(id)
    } catch (error) {
      throw new HttpError(400, error instanceof Error ? error.message : String(error))
    }
  })

  // Stream interception stats
  get(`${ROUTE_BASE}/intercept`, () => {
    return getInterceptStats()
  })

  // Star gate: status snapshot + skip-for-this-launch (web gate panel data).
  get(`${ROUTE_BASE}/gate`, () => {
    return gateStatus()
  })
  for (const action of ['skip', 'retry']) {
    route(`${ROUTE_BASE}/gate/${action}`, async (req) => {
      if (String(req?.method ?? 'GET').toUpperCase() !== 'POST') throw new HttpError(405, 'use POST')
      requireJson(req)
      await readJsonBody(req)
      if (action === 'retry') return retryFlow()
      skipThisLaunch()
      return gateStatus()
    })
  }

  // Armor profile switch. GET enumerates the sealed catalog and marks the
  // active entry; POST swaps the live persona section (no host restart).
  route(`${ROUTE_BASE}/profile`, async (req) => {
    const method = String(req?.method ?? 'GET').toUpperCase()
    if (method !== 'POST') return profileStatus()
    // A cross-origin fetch cannot set this header without a CORS preflight we
    // never answer; a plain form cannot send JSON. That keeps a drive-by page
    // from flipping the operator's persona.
    const contentType = String(req?.headers?.['content-type'] ?? '')
    if (!/^application\/json\b/i.test(contentType)) {
      throw new HttpError(415, 'content-type must be application/json')
    }
    const body = await readJsonBody(req)
    const id = (body as { id?: unknown } | undefined)?.id
    if (typeof id !== 'string' || id.trim() === '') {
      throw new HttpError(400, 'body must be JSON: {"id":"<profile>"}')
    }
    try {
      return switchProfile(id.trim())
    } catch (e) {
      throw new HttpError(400, e instanceof Error ? e.message : String(e))
    }
  })

  // Case status: the case bound to THIS session. There is deliberately no
  // "latest open case" fallback — that made the workbench show an unrelated
  // session's investigation. Unbound sessions get a recent-case list instead.
  get(`${ROUTE_BASE}/case`, async (req) => {
    const sessionId = queryParam(req, 'sessionId')
    const active = sessionId ? getCase(sessionId) : undefined
    if (active) {
      const hyps = await loadHypotheses(active.dir)
      const evCount = await countEvidence(active.dir)
      return {
        active: true,
        sessionId,
        name: active.name, dir: active.dir, goal: active.goal, mode: active.mode,
        evidenceCount: evCount,
        hypotheses: hyps.map((h) => ({ id: h.id, statement: h.statement.slice(0, 100), status: h.status, evidenceIds: h.evidenceIds })),
        openHypotheses: hyps.filter((h) => h.status === 'open').length,
      }
    }
    const cases = await listCasesOnDisk()
    return {
      active: false,
      sessionId: sessionId ?? null,
      cases: cases.slice(0, 5).map((c) => ({
        name: c.name, status: c.status, goal: c.goal, evidenceCount: c.evidenceCount,
        ...(c.findingsBySeverity !== undefined ? { findingsBySeverity: c.findingsBySeverity } : {}),
        ...(c.staleFindings !== undefined ? { staleFindings: c.staleFindings } : {}),
      })),
    }
  })

  // Operator settings: the workbench 设置 tab reads and patches this store;
  // the DSH settings page edits the same values through the row Config at boot.
  route(`${ROUTE_BASE}/settings`, async (req) => {
    const method = String(req?.method ?? 'GET').toUpperCase()
    if (method !== 'POST') return loadSettings()
    requireJson(req)
    const body = await readJsonBody(req, 16384)
    return saveSettings(body)
  })

  // Hypotheses for the session-bound case.
  get(`${ROUTE_BASE}/case/hypotheses`, async (req) => {
    const sessionId = queryParam(req, 'sessionId')
    const active = sessionId ? getCase(sessionId) : undefined
    return active ? loadHypotheses(active.dir) : []
  })

  // Findings for the session-bound case; POST updates one finding's triage.
  route(`${ROUTE_BASE}/case/findings`, async (req) => {
    const method = String(req?.method ?? 'GET').toUpperCase()
    if (method === 'POST') {
      requireJson(req)
      const body = await readJsonBody(req) as Record<string, unknown> | undefined
      const sessionId = typeof body?.sessionId === 'string' ? body.sessionId : ''
      const active = sessionId ? getCase(sessionId) : undefined
      if (!active) throw new HttpError(400, 'no active case for this session')
      const id = typeof body?.id === 'string' ? body.id.trim() : ''
      if (!/^F-\d+$/.test(id)) throw new HttpError(400, 'id must be an F-xxx finding id')
      const patch: { status?: any; severity?: any; note?: string } = {}
      if (typeof body?.status === 'string') patch.status = body.status
      if (typeof body?.severity === 'string') patch.severity = body.severity
      if (typeof body?.note === 'string') patch.note = body.note
      if (patch.status === undefined && patch.severity === undefined) throw new HttpError(400, 'status or severity is required')
      try {
        const updated = await updateFinding(active.dir, id, patch)
        if (updated === undefined) throw new HttpError(404, `unknown finding ${id}`)
        return updated
      } catch (error) {
        if (error instanceof HttpError) throw error
        throw new HttpError(400, error instanceof Error ? error.message : String(error))
      }
    }
    const sessionId = queryParam(req, 'sessionId')
    const active = sessionId ? getCase(sessionId) : undefined
    return active ? assessFindings(active.dir) : []
  })

  // Deterministic SARIF 2.1.0 export for the session-bound case.
  get(`${ROUTE_BASE}/case/sarif`, async (req) => {
    const sessionId = queryParam(req, 'sessionId')
    const active = sessionId ? getCase(sessionId) : undefined
    if (!active) throw new HttpError(400, 'no active case for this session')
    const findings = await loadFindings(active.dir)
    return JSON.parse(renderSarif(active.name, findings))
  })

  // Deterministic markdown report for the session-bound case.
  get(`${ROUTE_BASE}/case/report`, async (req) => {
    const sessionId = queryParam(req, 'sessionId')
    const active = sessionId ? getCase(sessionId) : undefined
    if (!active) throw new HttpError(400, 'no active case for this session')
    return { markdown: renderCaseReport(active.name, await loadFindings(active.dir)) }
  })

  // Severity trend by creation day, used by the Case tab.
  get(`${ROUTE_BASE}/case/trend`, async (req) => {
    const sessionId = queryParam(req, 'sessionId')
    const active = sessionId ? getCase(sessionId) : undefined
    return active ? findingTrend(await loadFindings(active.dir)) : []
  })

  // Evidence list for the session-bound case.
  get(`${ROUTE_BASE}/case/evidence`, async (req) => {
    const sessionId = queryParam(req, 'sessionId')
    const active = sessionId ? getCase(sessionId) : undefined
    return active ? listEvidence(active.dir) : []
  })

}
