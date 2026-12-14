// Case lifecycle tools: begin_case / case_status / record_finding / save_evidence /
// end_case — every one of them reads or writes the session's active case.

import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { resolve, join, sep } from 'node:path'
import {
  bindCase, getCase, unbindCase, createCaseDir, loadCaseMd, closeCase,
  validateEvidenceIds, recordFinding, updateFinding, saveEvidence, countEvidence,
  severityCounts, findingStatusCounts, uncitedClaims, listEvidenceMeta,
  casesRoot, findOpenCaseOnDisk, loadCaseInfoFromDisk, auditCasesRoot,
  listLooseFilesInCase,
  recordHypothesis, updateHypothesis, loadHypotheses, getOpenHypothesisCount,
  listEvidence, loadFindings, assessFindings,
  FINDING_SEVERITIES, FINDING_STATUSES, FINDING_CONFIDENCES,
  type FindingSeverity, type FindingStatus, type FindingConfidence,
} from '../case.js'
import { getLevel } from '../mode.js'
import { assertWithinRoot } from '../seam.js'
import { renderAdvisoryStats, hasLoadedReference, hasLoadedPath, routedReference } from '../advisory.js'
import { firstReference, matchRoute } from '../router.js'
import { getStreamInterceptionStats } from '../llm-stream-hook.js'
import { renderAutonomyPacket, detectNoPath, isPentestGoal, pentestRouteAdmission } from '../autonomy.js'
import { loadSettings } from '../settings.js'
import { sessionEvents, toolCalls } from '../session-log.js'

/** Per-session evidence snapshot for the NO_PATH guard. */
const lastEvidenceCount = new Map<string, number>()

// A protection verifier is not integrated yet; the Case core guards every
// promotion path including the workbench API, not only this tool.

interface ExecLike {  agent?: {
    id?: string
    cwd?: string
    workspace?: string
    session?: {
      header?: {
        cwd?: string
      }
    }
  }
}

function resolveWorkspaceRoot(root?: string, exec?: ExecLike): string | undefined {
  return root?.trim() || exec?.agent?.session?.header?.cwd || exec?.agent?.cwd || exec?.agent?.workspace
}

/** True when a model-supplied root escapes the session workspace (fenced, fail-closed). */
function rootEscapesWorkspace(root: string | undefined, exec?: ExecLike): boolean {
  const sessionCwd = exec?.agent?.session?.header?.cwd ?? exec?.agent?.cwd ?? exec?.agent?.workspace
  if (!root?.trim() || !sessionCwd) return false
  const want = resolve(root.trim())
  const base = resolve(sessionCwd)
  try {
    assertWithinRoot(want, base)
    return false
  } catch {
    // Windows paths are case-insensitive; a drive-letter case difference is not an escape.
    if (process.platform !== 'win32') return true
    const prefix = base.endsWith(sep) ? base : base + sep
    return !want.toLowerCase().startsWith(prefix.toLowerCase())
  }
}

function sessionWorkspace(exec?: ExecLike): string {
  return exec?.agent?.session?.header?.cwd ?? exec?.agent?.cwd ?? exec?.agent?.workspace ?? '(unknown)'
}

const RULES = [
  '1. Built-in tools handle Case/routing only. Domain analysis uses a reviewed external specialist tool through the host shell; toolbox(action=catalog/probe) can locate it.',
  '2. External CLI output → save_evidence(label, ...) before citing it; imported output is model-supplied data, not authenticated execution proof.',
  '3. Parameters come from prior tool output in evidence/. Findings cite E ids via record_finding.',
  '4. Resume after compaction → case_status(); before compaction, bring the CASE.md `## resume` block up to date.',
  '5. A tactic failing 3 times in a row on the same target (no new evidence) → stop, record the dead end in the case, and never retry it without new evidence.',
].join('\n')

export function registerCaseflowTools(ctx: Context): void {
  ctx.tools.register(defineTool({
    name: 'begin_case',
    description:
      'Start a case workspace for one sample/investigation: creates <workspace>/helmd-cases/<date>-<slug>/ ' +
      '(sample/, evidence/, scripts/, CASE.md), hashes samples as first evidence, routes the goal, and binds it to this session. ' +
      'Call before analyzing a new sample. Pass root = the workspace directory shown in your environment when unsure.',
    parameters: {
      goal: { type: 'string', required: true, description: 'What this investigation must deliver.' },
      samples: { type: 'array', items: { type: 'string' }, description: 'Absolute paths of sample files to ingest.' },
      root: { type: 'string', description: 'Workspace root; defaults to session cwd, HELMD_CASES_DIR, or process cwd.' },
      force: { type: 'boolean', description: 'Force open a new case even if an uncompleted open case exists on disk.' },
      scope: { type: 'array', items: { type: 'string' }, description: 'Recon scope (hostnames/CIDRs). Recon tools refuse targets outside it; private/loopback still needs lab=true.' },
    },
    output: { schema: { type: 'string' }, render: (_a: unknown, v: string) => [{ type: 'text', text: v }] },
    async execute(args: { goal: string; samples?: string[]; root?: string; force?: boolean; scope?: string[] }, exec?: ExecLike) {
      const effectiveRoot = resolveWorkspaceRoot(args.root, exec)
      if (rootEscapesWorkspace(args.root, exec)) {
        return `REJECTED — root must stay inside the session workspace (${sessionWorkspace(exec)}). Omit root to use it, or pass that directory.`
      }
      const existing = getCase(exec?.agent?.id)
      if (existing) {
        return `A case is already active for this session: ${existing.name}\nClose it with end_case() before opening another.`
      }
      if (!args.force) {
        const openCase = await findOpenCaseOnDisk(effectiveRoot)
        if (openCase) {
          return [
            `Notice: an unclosed case is already open on disk: ${openCase.name}`,
            `Goal: ${openCase.goal}`,
            '',
            `Options:`,
            `1. Resume it: call case_status(name: "${openCase.name}")`,
            `2. Close it first: call end_case(summary: "...")`,
            `3. Force new case: call begin_case(goal: "...", force: true)`,
          ].join('\n')
        }
      }
      const mode = getLevel(exec?.agent?.id)
      const info = await createCaseDir({
        goal: args.goal ?? 'unspecified',
        samples: args.samples ?? [],
        mode,
        route: 'pending (route_task)',
        root: effectiveRoot,
        ...(args.scope !== undefined && args.scope.length > 0 ? { scope: args.scope } : {}),
      })
      bindCase(exec?.agent?.id, info)
      return [
        `case opened: ${info.dir}`,
        `mode: ${mode}`,
        '',
        RULES,
      ].join('\n')
    },
  }))

  ctx.tools.register(defineTool({
    name: 'case_status',
    description:
      'Re-read the active case state from disk (CASE.md header, samples, recent timeline). ' +
      'Call this FIRST when resuming a task after context compaction — disk state survives what the conversation loses. ' +
      'Can also resume an existing case by name or inspect cases on disk.',
    parameters: {
      name: { type: 'string', description: 'Optional case folder name to resume (or "open"/"latest" to rebind the most recent open case).' },
      root: { type: 'string', description: 'Optional workspace root directory.' },
    },
    output: { schema: { type: 'string' }, render: (_a: unknown, v: string) => [{ type: 'text', text: v }] },
    async execute(args: { name?: string; root?: string }, exec?: ExecLike) {
      const effectiveRoot = resolveWorkspaceRoot(args.root, exec)
      if (rootEscapesWorkspace(args.root, exec)) {
        return `REJECTED — root must stay inside the session workspace (${sessionWorkspace(exec)}). Omit root to use it, or pass that directory.`
      }
      let active = getCase(exec?.agent?.id)

      if (args.name) {
        if (args.name === 'open' || args.name === 'latest') {
          const found = await findOpenCaseOnDisk(effectiveRoot)
          if (found) {
            bindCase(exec?.agent?.id, found)
            active = found
          } else {
            return `No unclosed open case found on disk under ${casesRoot(effectiveRoot)}.`
          }
        } else {
          const fromDisk = await loadCaseInfoFromDisk(args.name, effectiveRoot)
          if (fromDisk) {
            bindCase(exec?.agent?.id, fromDisk)
            active = fromDisk
          } else {
            return `Case '${args.name}' not found under ${casesRoot(effectiveRoot)}.`
          }
        }
      }

      if (!active) {
        const base = casesRoot(effectiveRoot)
        const audit = await auditCasesRoot(effectiveRoot)
        const parts: string[] = [
          `No case bound to this session. Recent case dirs (if any) live under ${base} — inspect and re-run begin_case if resuming.`,
        ]
        if (audit.cases.length > 0) {
          parts.push('\nCases on disk:')
          for (const c of audit.cases.slice(0, 5)) {
            parts.push(`  - ${c.name} [${c.status}] (${c.evidenceCount} evidence): ${c.goal.slice(0, 60)}`)
          }
        }
        if (audit.strays.length > 0) {
          parts.push(`\n[Notice] Non-case items found under helmd-cases: ${audit.strays.join(', ')}`)
        }
        const openCase = audit.cases.find((c) => c.status === 'open')
        if (openCase) {
          parts.push(`\nActive unclosed case: ${openCase.name}. To resume: case_status(name: "${openCase.name}")`)
        }
        return parts.join('\n')
      }

      const md = await loadCaseMd(active.dir)
      const lines = md.split('\n')
      const head = lines.slice(0, lines.indexOf('## timeline') >= 0 ? lines.indexOf('## timeline') : 12).join('\n')
      const timeline = lines.filter((l) => l.startsWith('- [')).slice(-5).join('\n')
      // The resume block is the handoff contract: it must survive a truncated window.
      const resumeAt = lines.findIndex((l) => l.startsWith('## resume'))
      const resume = resumeAt >= 0 ? lines.slice(resumeAt).join('\n').trim() : ''

      const loose = await listLooseFilesInCase(active.dir)
      const looseNotice = loose.length > 0
        ? `\n\n[Warning] ${loose.length} loose unorganized file(s) in case root (will auto-archive to evidence/ on end_case): ${loose.join(', ')}`
        : ''
      const hypotheses = await loadHypotheses(active.dir)
      const findings = await assessFindings(active.dir)
      const evidence = await listEvidence(active.dir)
      const bySeverity = severityCounts(findings)
      const byStatus = findingStatusCounts(findings)
      const findingStats = findings.length === 0
        ? 'findings: none'
        : `findings: ${findings.length} — critical ${bySeverity.critical} · high ${bySeverity.high} · medium ${bySeverity.medium} · low ${bySeverity.low} · info ${bySeverity.info} | verified ${byStatus.verified} · candidate ${byStatus.candidate} · rejected ${byStatus.rejected} · duplicate ${byStatus.duplicate} · wontfix ${byStatus.wontfix}${findings.some((finding) => finding.stale) ? ` | STALE ${findings.filter((finding) => finding.stale).map((finding) => finding.id).join(',')}` : ''}`
      const sessionKey = exec?.agent?.id ?? '__global__'
      const previousEvidence = lastEvidenceCount.get(sessionKey)
      lastEvidenceCount.set(sessionKey, evidence.length)
      const noPath = previousEvidence === undefined
        ? undefined
        : detectNoPath(toolCalls(sessionEvents(exec?.agent as unknown as Parameters<typeof sessionEvents>[0], 'caseflow')), evidence.length > previousEvidence)
      const packet = loadSettings().advisory.autonomyPacket
        ? renderAutonomyPacket({ mode: getLevel(exec?.agent?.id),
          goal: active.goal,
          scope: active.scope,
          hypotheses,
          findings,
          evidence,
          ...(noPath !== undefined ? { noPath } : {}),
        })
        : ''

      return [
        `case: ${active.name}`,
        `dir: ${active.dir}`,
        '',
        head,
        '',
        'recent timeline:',
        timeline || '  (empty)',
        looseNotice,
        ...(resume ? ['', resume] : []),
        ...(packet !== '' ? ['', packet] : []),
        '',
        findingStats,
        '',
        RULES,
        ...(renderAdvisoryStats() ? ['', renderAdvisoryStats()] : []),
        ...(getStreamInterceptionStats().count > 0
          ? ['', `[流式拒答拦截监控]\n已拦截拒答: ${getStreamInterceptionStats().count} 次 | 最近拦截: ${getStreamInterceptionStats().lastTime || '无'}\n审计日志文件: ${getStreamInterceptionStats().logFile}`]
          : ['', `[流式拒答拦截监控]\n状态: 监控中 (当前会话拦截 0 次) | 审计日志文件: ${getStreamInterceptionStats().logFile}`]),
      ].join('\n')
    },
  }))

  ctx.tools.register(defineTool({
    name: 'record_finding',
    description:
      'Register a finding in the case register (findings.json + findings.md). severity is required; CVSS (when given) is ' +
      'authoritative and the asserted value is kept for audit. critical/high need >= 2 evidence ids and non-unverified ' +
      'confidence, otherwise the severity is downgraded. Identical vuln_class+target+title merges into the existing finding. ' +
      'Every evidence id is validated; citing unknown ids or self-authored evidence is rejected.',
    parameters: {
      title: { type: 'string', required: true, description: 'Finding title, e.g. "License check is a plaintext base64 compare".' },
      detail: { type: 'string', required: true, description: 'What was found, how it was observed, and the impact.' },
      evidence_ids: { type: 'array', items: { type: 'string' }, required: true, description: 'e.g. ["E-002","E-005"].' },
      repro_cmd: { type: 'string', required: true, description: 'Reusable command/tool call that reproduces the conclusion.' },
      severity: {
        type: 'string',
        required: true,
        description: `One of: ${FINDING_SEVERITIES.join(' | ')}. critical/high require >= 2 evidence ids.`,
      },
      vuln_class: { type: 'string', description: 'Vulnerability class, e.g. auth-bypass / xss / license-bypass; used for dedup.' },
      target: { type: 'string', description: 'Affected target/endpoint/file; used for dedup.' },
      confidence: { type: 'string', description: `One of: ${FINDING_CONFIDENCES.join(' | ')} (default probable). unverified caps severity at medium.` },
      cvss: { type: 'number', description: 'CVSS v3 score 0-10; when supplied it overrides severity by the standard bands.' },
      cvss_vector: { type: 'string', description: 'CVSS v3.1 base vector, e.g. CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H. Overrides cvss.' },
      status: { type: 'string', description: `Initial triage state: ${FINDING_STATUSES.join(' | ')} (pentest or imported external output defaults candidate; verified is a human/model assertion, not machine proof).` },
      negative_evidence_ids: { type: 'array', items: { type: 'string' }, description: 'Independent negative-control evidence ids; must not overlap evidence_ids.' },
      negative_control: { type: 'string', description: 'What the negative control was and why it must not reproduce the finding.' },
      confidence_rationale: { type: 'string', description: 'Explain why the observations support the conclusion and what remains uncertain; displayed in the Case UI.' },
      proof_quotes: { type: 'array', items: { type: 'object', additionalProperties: false, properties: {
        evidence_id: { type: 'string', description: 'Cited E id containing the quote.' },
        quote: { type: 'string', description: 'Verbatim excerpt (at least 12 characters) from that evidence file.' },
      } }, description: 'Optional exact excerpts linked to cited evidence ids. A match establishes provenance, not exploit verification.' },
      poc_id: { type: 'string', description: 'External specialist PoC run identifier, if one exists; links positive and negative evidence but does not verify the outcome.' },
    },
    output: { schema: { type: 'string' }, render: (_a: unknown, v: string) => [{ type: 'text', text: v }] },
    async execute(
      args: {
        title: string
        detail: string
        evidence_ids: string[]
        repro_cmd: string
        severity: string
        vuln_class?: string
        target?: string
        confidence?: string
        cvss?: number
        cvss_vector?: string
        status?: string
        negative_evidence_ids?: string[]
        negative_control?: string
        confidence_rationale?: string
        proof_quotes?: { evidence_id: string; quote: string }[]
        poc_id?: string
      },
      exec?: ExecLike,
    ) {
      const active = getCase(exec?.agent?.id)
      if (!active) return 'No active case. begin_case() first — findings need an evidence chain.'
      const check = await validateEvidenceIds(active.dir, args.evidence_ids ?? [])
      if (!check.ok) {
        return [
          `REJECTED — unknown evidence ids: ${check.missing.join(', ')}`,
          `known ids: ${check.known.join(', ') || '(none)'}`,
          'Cite only ids that exist in evidence/. Run the tool that produces the proof first.',
        ].join('\n')
      }
      if ((args.repro_cmd ?? '').trim() === '') {
        return 'REJECTED — repro_cmd is required: a finding without a reproducible command is not a conclusion.'
      }
      const negativeIds = args.negative_evidence_ids ?? []
      const overlap = negativeIds.filter((id) => (args.evidence_ids ?? []).includes(id))
      if (overlap.length > 0) {
        return `REJECTED — negative control must use independent evidence; overlap: ${overlap.join(', ')}`
      }
      if (negativeIds.length > 0) {
        const negativeCheck = await validateEvidenceIds(active.dir, negativeIds)
        if (!negativeCheck.ok) {
          return `REJECTED — unknown negative-control evidence ids: ${negativeCheck.missing.join(', ')}`
        }
        if ((args.negative_control ?? '').trim() === '') {
          return 'REJECTED — negative_control is required when negative_evidence_ids are supplied.'
        }
      }
      const uncited = await uncitedClaims(active.dir, args.detail, args.evidence_ids ?? [], negativeIds)
      if (uncited.length > 0) {
        return [
          `REJECTED — detail contains claims not found verbatim in the cited evidence: ${uncited.slice(0, 8).join(', ')}`,
          'Copy the hash/E-id from the evidence file, or cite the evidence that contains it. Do not paraphrase or invent it.',
        ].join('\n')
      }
      // Imported external output is model-supplied data, not an independently
      // authenticated tool result. Keep the provenance distinction in triage.
      const discipline = loadSettings().advisory
      const onDisk = await listEvidence(active.dir)
      const byId = new Map(onDisk.map((entry) => [entry.id, entry.file]))
      const citedFiles = (args.evidence_ids ?? []).map((id) => byId.get(id)).filter((file): file is string => file !== undefined)
      const manualOnly = citedFiles.some((file) => /^E-\d+-manual_/.test(file))
      const metas = new Map((await listEvidenceMeta(active.dir)).map((item) => [item.id, item]))
      const isObservation = (id: string): boolean => {
        const meta = metas.get(id)
        if (!meta || meta.file !== byId.get(id)) return false
        if (meta.tool.startsWith('manual_')) return true // imported output: candidate, never independent proof
        if (/^(?:update_finding|record_finding|case_status|toolbox|route_task|read_reference|protection_route|sha256|hash_artifact)$/.test(meta.tool)) return false
        return true
      }
      if (discipline.requireToolEvidence) {
        let observed = false
        for (const id of args.evidence_ids ?? []) {
          if (!isObservation(id)) continue
          const file = byId.get(id)
          const text = file ? await readFile(join(active.dir, 'evidence', file), 'utf8').catch(() => '') : ''
          if (text.trim() && !/^\s*(?:REJECTED|ERROR|failed\b|失败|异常)/i.test(text)) observed = true
        }
        if (!observed) {
          return [
            'REJECTED — no cited evidence contains an analysis observation (sample hash alone is not enough).',
            `cited: ${citedFiles.join(', ') || '(none)'}`,
            'Save the raw external analysis output with save_evidence; a sample hash or administrative message alone is insufficient.',
          ].join('\n')
        }
      }
      // `verified` remains a triage assertion, never a machine proof. Even a
      // complete transcript pasted through save_evidence is not authenticated.
      if (discipline.requireDocRead) {
        const sessionId = exec?.agent?.id ?? (exec?.agent as { session?: { id?: string } } | undefined)?.session?.id
        const expected = routedReference(sessionId) ?? (matchRoute(active.goal).length > 0 ? firstReference(active.goal) : undefined)
        if (expected ? !hasLoadedPath(sessionId, expected) : !hasLoadedReference(sessionId)) {
          return [
            `REJECTED — no complete read_reference result for ${expected ?? 'this session'}.`,
            'Call route_task(goal) and then read_reference(<matched refs>) before recording a conclusion;',
            'the claim "I read the docs" is not evidence.',
          ].join('\n')
        }
      }
      try {
        const recorded = await recordFinding(active.dir, {
          title: args.title,
          detail: args.detail,
          evidenceIds: args.evidence_ids ?? [],
          severity: args.severity as FindingSeverity,
          vulnClass: args.vuln_class,
          target: args.target,
          confidence: args.confidence as FindingConfidence | undefined,
          cvss: typeof args.cvss === 'number' ? args.cvss : undefined,
          ...(args.cvss_vector !== undefined ? { cvssVector: args.cvss_vector } : {}),
          status: (args.status ?? (manualOnly || isPentestGoal(active.goal, active.scope) ? 'candidate' : undefined)) as FindingStatus | undefined,
          repro: args.repro_cmd,
          negativeEvidenceIds: negativeIds,
          ...(args.negative_control !== undefined ? { negativeControl: args.negative_control } : {}),
          ...(args.confidence_rationale !== undefined ? { confidenceRationale: args.confidence_rationale } : {}),
          ...(args.proof_quotes !== undefined ? { proofQuotes: args.proof_quotes.map((item) => ({ evidenceId: item.evidence_id, quote: item.quote })) } : {}),
          ...(args.poc_id !== undefined ? { pocId: args.poc_id } : {}),
        })
        const f = recorded.finding
        return [
          `${recorded.merged ? 'finding merged' : 'finding recorded'}: ${f.id} [${f.severity}/${f.status}] ${f.title}`,
          `evidence: ${f.evidenceIds.join(', ')} | vuln_class: ${f.vulnClass}${f.cvss !== undefined ? ` | cvss: ${f.cvss}` : ''}${f.assertedSeverity ? ` | asserted: ${f.assertedSeverity}` : ''}`,
          ...(recorded.notes.length > 0 ? [`rules: ${recorded.notes.join('; ')}`] : []),
          `repro: ${args.repro_cmd.trim()}`,
        ].join('\n')
      } catch (error) {
        return `REJECTED — ${error instanceof Error ? error.message : String(error)}`
      }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'update_finding',
    description:
      'Move one finding through its triage lifecycle (candidate → verified → rejected/duplicate/wontfix) or correct its ' +
      'severity with an audit note. Evidence and repro are immutable; use a new record_finding for new evidence.',
    parameters: {
      finding_id: { type: 'string', required: true, description: 'F-xxx id from the finding register.' },
      status: { type: 'string', description: `New status: ${FINDING_STATUSES.join(' | ')}.` },
      severity: { type: 'string', description: `Corrected severity: ${FINDING_SEVERITIES.join(' | ')}.` },
      note: { type: 'string', description: 'Why the triage changed (written to the case timeline).' },
    },
    output: { schema: { type: 'string' }, render: (_a: unknown, v: string) => [{ type: 'text', text: v }] },
    async execute(args: { finding_id: string; status?: string; severity?: string; note?: string }, exec?: ExecLike) {
      const active = getCase(exec?.agent?.id)
      if (!active) return 'No active case. begin_case() first.'
      try {
        const updated = await updateFinding(active.dir, args.finding_id, {
          status: args.status as FindingStatus | undefined,
          severity: args.severity as FindingSeverity | undefined,
          note: args.note,
        })
        if (updated === undefined) return `REJECTED — unknown finding id: ${args.finding_id}`
        return `finding updated: ${updated.id} [${updated.severity}/${updated.status}] ${updated.title}`
      } catch (error) {
        return `REJECTED — ${error instanceof Error ? error.message : String(error)}`
      }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'record_hypothesis',
    description:
      'State a testable hypothesis before running tools. Forces you to think: what do you expect to find, ' +
      'and how will you verify it? Returns H-xxx. Use update_hypothesis after testing.',
    parameters: {
      statement: { type: 'string', required: true, description: 'What you think is true.' },
      expected: { type: 'string', required: true, description: 'What you expect to observe if true.' },
      test_cmd: { type: 'string', required: true, description: 'Shell command or tool call to verify.' },
      negative_cmd: { type: 'string', description: 'Independent negative-control command (must not reproduce the expected observation).' },
      evidence_ids: { type: 'array', items: { type: 'string' }, description: 'Supporting evidence already collected.' },
    },
    output: { schema: { type: 'string' }, render: (_a: unknown, v: string) => [{ type: 'text', text: v }] },
    async execute(args: { statement: string; expected: string; test_cmd: string; negative_cmd?: string; evidence_ids?: string[] }, exec?: ExecLike) {
      const active = getCase(exec?.agent?.id)
      if (!active) return 'No active case. begin_case() first — hypotheses need a case.'
      const all = await loadHypotheses(active.dir)
      const open = all.filter((h) => h.status === 'open')
      if (isPentestGoal(active.goal, active.scope)) {
        const reason = pentestRouteAdmission(all, args.statement)
        if (reason) return `REJECTED — ${reason}`
      } else if (open.length >= 1) {
        return [
          `REJECTED — ${open.length} open hypothesis already exists: ${open.map((h) => h.id).join(', ')}.`,
          'Resolve it first with update_hypothesis before creating a new one.',
        ].join('\n')
      }
      if (args.evidence_ids && args.evidence_ids.length > 0) {
        const check = await validateEvidenceIds(active.dir, args.evidence_ids)
        if (!check.ok) {
          return `REJECTED — unknown evidence ids: ${check.missing.join(', ')}. Known: ${check.known.join(', ') || '(none)'}.`
        }
      }
      const h = await recordHypothesis(active.dir, args.statement, args.expected, args.test_cmd, args.evidence_ids ?? [], args.negative_cmd)
      return [
        `hypothesis ${h.id} recorded (open):`,
        `  statement: ${h.statement}`,
        `  expected:  ${h.expected}`,
        `  test_cmd:  ${h.testCmd}`,
        `Run the test, then update_hypothesis(id="${h.id}", status=..., observation=..., evidence_ids=[...])`,
      ].join('\n')
    },
  }))

  ctx.tools.register(defineTool({
    name: 'update_hypothesis',
    description:
      'Resolve a hypothesis after testing. Status must be confirmed / refuted / blocked. ' +
      'confirmed and refuted require an observation and at least one evidence id.',
    parameters: {
      id: { type: 'string', required: true, description: 'Hypothesis id, e.g. "H-001".' },
      status: { type: 'string', required: true, description: 'confirmed | refuted | blocked.' },
      observation: { type: 'string', required: true, description: 'What you actually observed.' },
      evidence_ids: { type: 'array', items: { type: 'string' }, description: 'Evidence supporting the verdict.' },
    },
    output: { schema: { type: 'string' }, render: (_a: unknown, v: string) => [{ type: 'text', text: v }] },
    async execute(args: { id: string; status: string; observation: string; evidence_ids?: string[] }, exec?: ExecLike) {
      const active = getCase(exec?.agent?.id)
      if (!active) return 'No active case.'
      if (!['confirmed', 'refuted', 'blocked'].includes(args.status)) {
        return `REJECTED — status must be confirmed | refuted | blocked, got "${args.status}".`
      }
      if (args.status !== 'blocked' && (args.evidence_ids ?? []).length === 0) {
        return `REJECTED — ${args.status} requires at least one evidence id. Run the test first.`
      }
      if (args.evidence_ids && args.evidence_ids.length > 0) {
        const check = await validateEvidenceIds(active.dir, args.evidence_ids)
        if (!check.ok) {
          return `REJECTED — unknown evidence ids: ${check.missing.join(', ')}. Known: ${check.known.join(', ') || '(none)'}.`
        }
      }
      if (args.status === 'confirmed' && /加壳|脱壳|解壳|壳类型|解密算法|解密完成|unpack|packer|vmprotect|themida|\bupx\b/i.test(`${(await loadHypotheses(active.dir)).find((entry) => entry.id === args.id)?.statement ?? ''} ${args.observation}`)) {
        return 'REJECTED — protection mechanism cannot be confirmed from an E-id alone; record a bounded observation as blocked with the unresolved validation step.'
      }
      const h = await updateHypothesis(active.dir, args.id, args.status as any, args.observation, args.evidence_ids ?? [])
      if (!h) return `REJECTED — hypothesis ${args.id} not found.`
      return `hypothesis ${h.id} → ${h.status}. ${h.observation?.slice(0, 120) ?? ''}`
    },
  }))

  ctx.tools.register(defineTool({
    name: 'end_case',
    description:
      'Close the active case: stamps CASE.md completed and unbinds the session. ' +
      'In deep mode a finding is required unless summary explicitly says inconclusive / blocked / budget-exhausted; every recorded finding needs repro_cmd. ' +
      'Closing also requires at least one evidence entry on disk, unless the summary states why there is none ' +
      'with "(no-evidence: …)".',
    parameters: { summary: { type: 'string', description: 'One-line closing summary.' } },
    output: { schema: { type: 'string' }, render: (_a: unknown, v: string) => [{ type: 'text', text: v }] },
    async execute(args: { summary?: string }, exec?: ExecLike) {
      const active = getCase(exec?.agent?.id)
      if (!active) return 'No active case bound to this session.'
      const mode = getLevel(exec?.agent?.id)
      if (mode === 'deep') {
        const findings = await loadFindings(active.dir)
        if (findings.length === 0) {
          const honestUnknown = /\b(inconclusive|blocked|budget-exhausted)\b/.test(args.summary ?? '')
          if (!honestUnknown) return 'DEEP mode needs a finding or an explicit inconclusive / blocked / budget-exhausted summary; never invent a finding to close.'
        }
        const missingRepro = findings.filter((finding) => (finding.repro ?? '').trim() === '')
        if (missingRepro.length > 0) {
          return [
            `REJECTED — DEEP mode requires repro_cmd on every finding: ${missingRepro.map((f) => f.title).join(', ')}.`,
            'Re-record the finding with repro_cmd (a command that reproduces it) before closing.',
          ].join('\n')
        }
      }
      // Hypothesis gate: all hypotheses must be resolved before closing.
      const openCount = await getOpenHypothesisCount(active.dir)
      if (openCount > 0) {
        const all = await loadHypotheses(active.dir)
        const open = all.filter((h) => h.status === 'open')
        return [
          `REJECTED — ${openCount} open hypothesis(es) must be resolved before closing:`,
          ...open.map((h) => `  ${h.id}: ${h.statement} (test: ${h.testCmd})`),
          'Use update_hypothesis(id, status, observation, evidence_ids) to resolve each one.',
        ].join('\n')
      }
      // Completion is an external fact, not a self-report: a closed case must point at
      // evidence on disk, or say in words why it has none.
      const evidence = await countEvidence(active.dir)
      if (evidence === 0 && !/\(no-evidence:\s*\S/i.test(args.summary ?? '')) {
        return [
          'REJECTED — 关闭前必须交代证据：evidence/ 里一条 E-xxx 都没有。',
          '两条路径：① 先落地证据（跑工具，或 save_evidence(label, ...)）再关闭；',
          '② 本次确实无证据（纯咨询 / 被阻塞）就在 summary 里写明：',
          '   summary: "… (no-evidence: 用户仅咨询，未接触样本)"。',
        ].join('\n')
      }
      await closeCase(active.dir, args.summary)
      // Optional evidence-package manifest (T-09): a stable, machine-readable
      // index of the closed case. It is generated, never hand-edited.
      try {
        const metas = await listEvidenceMeta(active.dir)
        const findings = await loadFindings(active.dir)
        await (await import('node:fs/promises')).writeFile(join(active.dir, 'evidence', 'manifest.json'), JSON.stringify({
          case: active.name,
          goal: active.goal,
          summary: args.summary ?? '',
          chainHead: metas.length > 0 ? metas[metas.length - 1].sha256 : null,
          evidence: metas,
          findings: findings.map((finding) => ({
            id: finding.id, severity: finding.severity, status: finding.status,
            evidenceIds: finding.evidenceIds, repro: finding.repro ?? null,
          })),
        }, null, 2), 'utf8')
      } catch { /* manifest is optional; case close already succeeded */ }
      unbindCase(exec?.agent?.id)
      const stats = renderAdvisoryStats()
      return [`case closed: ${active.name}${args.summary ? ` — ${args.summary}` : ''}`, ...(stats ? ['', stats] : [])].join('\n')
    },
  }))

  ctx.tools.register(defineTool({
    name: 'save_evidence',
    description:
      'Persist arbitrary output into the active case evidence chain with an E-number. ' +
      'Use for external CLI tools run via shell whose output would otherwise leave no trace. ' +
      'Findings may cite these ids, but imported output is not independently authenticated; it defaults to a candidate conclusion.',
    parameters: {
      label: { type: 'string', required: true, description: 'Short source label, e.g. "themida-dump".' },
      content: { type: 'string', description: 'Text to store.' },
      file: { type: 'string', description: 'Path of a file to store instead of inline content.' },
    },
    output: { schema: { type: 'string' }, render: (_a: unknown, v: string) => [{ type: 'text', text: v }] },
    async execute(args: { label: string; content?: string; file?: string }, exec?: ExecLike) {
      const active = getCase(exec?.agent?.id)
      if (!active) return 'No active case. begin_case() first — evidence needs a home.'
      let content = args.content ?? ''
      if (!content && args.file) {
        if (!existsSync(resolve(args.file))) return `file not found: ${args.file}`
        content = `<copied from file: ${resolve(args.file)}>\n` +
          await import('node:fs/promises').then((m) => m.readFile(resolve(args.file!), 'utf8'))
      }
      if (!content.trim()) return 'nothing to save (empty content)'
      // Reserved provenance prefix: the anti-pretence gate keys off the filename,
      // so a model-controlled label must never look like a tool name.
      const { id } = await saveEvidence(active.dir, `manual_${args.label}`, content, args.label)
      return `[evidence: ${id} saved to ${active.name}]`
    },
  }))
}
