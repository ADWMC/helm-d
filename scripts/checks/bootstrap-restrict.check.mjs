// Subject: the first-turn tool anchor on hosts that no longer expose
// `tools.resolve` (dsh >= 0.2.3-alpha.3). The per-agent path narrows with
// `agent.ctx.tools.restrict({ allow })`, lifts the restriction on the first
// promotion event, stays idempotent across repeated wakes, never touches a
// subagent, and disposes with the plugin. No installed host is required — the
// agent/ctx surface is the minimal shape the plugin consumes.
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { distDir, distReady } from './artifacts.mjs'
import { createReporter, skip } from './reporter.mjs'

if (!distReady()) skip('bootstrap-restrict', 'need packages/helmd/dist (run pnpm build)')
const report = createReporter('bootstrap-restrict')
const { applyBootstrapFilter } = await import(pathToFileURL(join(distDir, 'bootstrap.js')).href)

const SHELL = process.platform === 'win32' ? 'pwsh' : 'bash'
const ANCHOR = [SHELL, 'read', 'route_task', 'read_reference']
const FULL = [...ANCHOR, 'glob', 'edit']

function makeHost(catalog = FULL) {
  const handlers = new Map()
  const warnings = []
  const ctx = {
    tools: { getAll: () => catalog.map((name) => ({ name })) },
    logger: { warn: (message) => { warnings.push(message) } },
    on(name, callback) {
      const list = handlers.get(name) ?? []
      list.push(callback)
      handlers.set(name, list)
      return () => {}
    },
  }
  const emit = (name, ...args) => { for (const callback of handlers.get(name) ?? []) callback(...args) }
  applyBootstrapFilter(ctx, { shellTools: [SHELL], commonTools: ['read', 'route_task', 'read_reference'], promoteOn: 'either' })
  return { emit, warnings, ctx }
}

function makeAgent(id, events = [], header = undefined, catalog = FULL) {
  const restriction = { active: false, filter: null, lifts: 0, calls: 0 }
  const tools = {
    getAll: () => catalog.map((name) => ({ name })),
    restrict: (filter) => {
      if (restriction.active) throw new Error('restrict() called twice for one agent')
      restriction.active = true
      restriction.filter = filter
      restriction.calls += 1
      return () => { restriction.active = false; restriction.lifts += 1 }
    },
  }
  return {
    agent: {
      id,
      ctx: { tools },
      session: { id, ...(header === undefined ? {} : { header }), snapshotEvents: () => events },
    },
    restriction,
  }
}

await report.check('a cold agent is narrowed to the anchor set through its own ctx', () => {
  const host = makeHost()
  const { agent, restriction } = makeAgent('cold')
  host.emit('agent/created', { agent })
  assert.equal(restriction.active, true, 'the per-agent restriction must be installed')
  assert.deepEqual(restriction.filter, { allow: ANCHOR })
})

await report.check('repeated wakes and status flips never stack a second restriction', () => {
  const host = makeHost()
  const { agent, restriction } = makeAgent('idempotent')
  host.emit('agent/created', { agent })
  host.emit('agent/status', { agent, status: 'running' })
  host.emit('agent/status', { agent, status: 'idle' })
  host.emit('agent/status', { agent, status: 'running' })
  assert.equal(restriction.calls, 1)
})

await report.check('the first promotion event lifts the restriction and the next wake stays open', () => {
  const host = makeHost()
  const events = []
  const { agent, restriction } = makeAgent('promote', events)
  host.emit('agent/created', { agent })
  const event = { type: 'tool/call', data: { name: 'read_reference', arguments: '{}' } }
  events.push(event)
  host.emit('session/event', agent.session, event)
  assert.equal(restriction.active, false, 'tool/call must lift the first-turn window')
  assert.equal(restriction.lifts, 1)
  host.emit('agent/status', { agent, status: 'running' })
  assert.equal(restriction.calls, 1, 'a promoted agent must not be narrowed again')
})

await report.check('an assistant message also promotes, and a resumed promoted session starts open', () => {
  const host = makeHost()
  const events = []
  const { agent, restriction } = makeAgent('assistant', events)
  host.emit('agent/created', { agent })
  const event = { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'ok' }] } } }
  events.push(event)
  host.emit('session/event', agent.session, event)
  assert.equal(restriction.active, false)

  const resumed = makeAgent('resumed', [{ type: 'assistant/message', data: {} }])
  host.emit('agent/created', { agent: resumed.agent })
  assert.equal(resumed.restriction.calls, 0, 'prior promotion in the log is respected at creation')
})

await report.check('a subagent child is never restricted', () => {
  const host = makeHost()
  const { agent, restriction } = makeAgent('child', [], { delegationDepth: 1 })
  host.emit('agent/created', { agent })
  host.emit('agent/status', { agent, status: 'running' })
  assert.equal(restriction.calls, 0)
})

await report.check('an agent without an anchor set is left un-restricted with one warning', () => {
  const host = makeHost(['pwsh', 'glob'])
  const { agent, restriction } = makeAgent('missing-read', [], undefined, ['pwsh', 'glob'])
  host.emit('agent/created', { agent })
  assert.equal(restriction.calls, 0)
  assert.equal(host.warnings.length, 1)
  assert.match(host.warnings[0], /bootstrap disabled|expected exactly one bootstrap shell/)
})

await report.check('plugin disposal lifts every live restriction', () => {
  const host = makeHost()
  const first = makeAgent('dispose-1')
  const second = makeAgent('dispose-2')
  host.emit('agent/created', { agent: first.agent })
  host.emit('agent/created', { agent: second.agent })
  host.emit('dispose')
  assert.equal(first.restriction.active, false)
  assert.equal(second.restriction.active, false)
})

await report.check('final catalog also masks agent-local tools and restores after promotion and unload', () => {
  const host = makeHost([...FULL, 'cua_run_code'])
  const originalOther = host.ctx.tools.getAll({ id: 'other' })
  const { agent } = makeAgent('local-tool')
  host.emit('agent/created', { agent })
  assert.deepEqual(host.ctx.tools.getAll(agent).map(tool => tool.name), ANCHOR)
  assert.deepEqual(host.ctx.tools.getAll({ id: 'other' }), originalOther)
  agent.session.snapshotEvents = () => [{ type: 'tool/call', data: {} }]
  assert.ok(host.ctx.tools.getAll(agent).some(tool => tool.name === 'cua_run_code'))
  host.emit('dispose')
  assert.ok(host.ctx.tools.getAll(agent).some(tool => tool.name === 'cua_run_code'))
})

report.finish()
