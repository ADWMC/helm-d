// Exercises compiled plugin hooks through the installed host's real assembly,
// interpolation, admission and Session.append, without an LLM or persistent host.
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { hostSessionEntry, distDir, distReady } from './artifacts.mjs'
import { createReporter, skip } from './reporter.mjs'

const entry = hostSessionEntry()
if (!entry || !distReady()) skip('host-prompt-contract', 'need built plugin and installed dsh')
const hostRequire = createRequire(entry)
let SystemPrompt, ToolsService, Context
try {
  ;({ SystemPrompt } = await import(pathToFileURL(hostRequire.resolve('@deepseek-ai/dsh-system-prompt'))))
  ;({ ToolsService } = await import(pathToFileURL(hostRequire.resolve('@deepseek-ai/dsh-tools'))))
  ;({ Context } = await import(pathToFileURL(hostRequire.resolve('@deepseek-ai/cordis'))))
} catch (error) { skip('host-prompt-contract', `host services unavailable: ${error.message}`) }
if (typeof SystemPrompt.prototype.systemUpdates !== 'function') {
  skip('host-prompt-contract', 'installed host predates section admission; legacy paths covered separately')
}
const home = mkdtempSync(join(tmpdir(), 'helmd-host-contract-'))
process.env.DSH_HOME = home
process.env.HELMD_TOOLS_DIR = join(home, 'ledger')
const built = name => import(pathToFileURL(join(distDir, name + '.js')))
const { Session } = await import(pathToFileURL(entry))
const { createMessage } = await import(pathToFileURL(hostRequire.resolve('@deepseek-ai/dsh-llm')))
const cases = await built('case')
const { registerCaseContext } = await built('case-context')
const { registerReferencePreview } = await built('reference-preview')
const { registerAdvisoryHook, REPORT_KEY } = await built('advisory-hook')
const advisory = await built('advisory')
const { applyBootstrapFilter } = await built('bootstrap')
const { openUserTurn } = await built('session-log')
const report = createReporter('host-prompt-contract')
const user = text => ({ id: text, role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text }] })
function claimed(text) {
  return [
    { type: 'agent/inbox/spliced', data: { target: 'next-turn', start: 0, inserted: [user(text)] } },
    { type: 'turn/start', data: { turn: 1 } },
    { type: 'agent/inbox/spliced', data: { target: 'next-turn', start: 0, removedCount: 1, inserted: [] } },
  ]
}
function harness(id, events = []) {
  const ctx = new Context()
  const prompt = new SystemPrompt(ctx, SystemPrompt.Config({ includeHarnessIdentity: false }))
  // Only projection persistence is replaced. Assembly and admission remain host code.
  let state = { sections: [], complete: false, needsRebuild: false }
  prompt.admission = { stateOf: () => state }
  const session = Session.create('contract-' + id)
  session.append('turn/start', { turn: 1 })
  session.append('step/start', { turn: 1, step: 1 })
  const agent = { id, session: { id, snapshotEvents: () => events } }
  async function commit() {
    const assembled = await prompt.assemble({ agent, session })
    const updates = assembled.systemUpdates(false)
    for (const { message, intent } of updates) {
      session.append('system/message', { turn: 1, step: 1, message }, intent)
      const source = message.source
      const effective = new Map((source.reset ? [] : state.sections).map(s => [s.name, s]))
      for (const s of source.sections ?? []) {
        if (s.state === 'retired') effective.delete(s.name)
        else effective.set(s.name, { name: s.name, order: s.order, text: message.content[s.contentIndex].text })
      }
      state = { sections: [...effective.values()], complete: source.complete === true, needsRebuild: false }
    }
    return { assembled, updates }
  }
  return { ctx, prompt, session, agent, events, commit, state: () => state }
}

try {
  if (typeof Session?.create === 'function') {
  await report.check('all dynamic sections are literal, serializable and idempotent in the real host', async () => {
    const h = harness('case-and-preview', claimed('分析 ELF，进展如何？'))
    const dir = join(home, 'helmd-cases', 'contract')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'CASE.md'), 'status: open\n')
    cases.bindCase(h.agent.id, { dir, name: 'contract', goal: 'Inspect literal {{config}} and {{7*7}}', mode: 'full', route: 'reverse' })
    registerAdvisoryHook(h.ctx)
    registerReferencePreview(h.ctx)
    registerCaseContext(h.ctx)
    const { assembled, updates } = await h.commit()
    for (const name of ['helm-d:case', 'helmd:reference-preview', 'helmd:advisories']) {
      const s = assembled.sections.find(s => s.name === name)
      assert.ok(s?.text.length > 0, name)
      assert.ok(Number.isFinite(s.order), name)
      assert.equal(s.interpolate, false, name)
    }
    assert.equal(assembled.sections.find(s => s.name === 'deployment:persona-prefix').text, '', 'advisories must not also mutate the host persona')
    assert.ok(advisory.advisoryQueue(h.agent.id).some(a => a.key === REPORT_KEY))
    assert.ok(updates.length > 0)
    assert.equal((await h.commit()).updates.length, 0, 'same assembly must not append duplicates')
    assert.match(h.state().sections.find(s => s.name === 'helm-d:case').text, /\{\{config\}\}/)
    cases.unbindCase(h.agent.id)
    h.events.push({ type: 'assistant/message', data: { message: { content: [{ type: 'text', text: '已知问题：检查结束。' }] } } })
    await h.commit()
    for (const name of ['helm-d:case', 'helmd:reference-preview', 'helmd:advisories']) {
      assert.equal(h.state().sections.find(s => s.name === name)?.text, '', name + ' must explicitly withdraw old instructions')
    }
  })
  } else {
    console.log('  note: host exposes no Session.create (moved to dsh-session-store); section-admission harness skipped')
  }

  await report.check('context snapshots and canceled inbox entries never become new operator input', () => {
    const events = claimed('Actual task')
    events.push({ type: 'user/message', data: { message: { source: { kind: 'runtime-context' }, content: [{ type: 'text', text: 'Synthetic snapshot' }] } } })
    assert.equal(openUserTurn(events).text, 'Actual task')
    events.push({ type: 'assistant/message' })
    assert.equal(openUserTurn(events), undefined)
    events.push({ type: 'agent/inbox/spliced', data: { target: 'next-turn', start: 0, inserted: [user('Canceled task')] } })
    events.push({ type: 'agent/inbox/spliced', data: { target: 'next-turn', start: 0, removedCount: 1, inserted: [], outcome: 'canceled' } })
    assert.equal(openUserTurn(events), undefined)
    events.push(...claimed('Fresh task'))
    assert.equal(openUserTurn(events).text, 'Fresh task')
  })

  if (typeof Session?.create === 'function') {
  await report.check('old serialized case sections recover through a literal replacement', async () => {
    const h = harness('old-case')
    const old = createMessage({ role: 'system', content: [{ type: 'text', text: 'This session is already bound to the old case.' }], source: { kind: 'system-prompt', sections: [{ name: 'helm-d:case', order: 1000100, state: 'active', contentIndex: 0 }] } })
    // Keep the explicit in-memory projection consistent by first admitting a provider.
    const dispose = h.prompt.section({ name: 'helm-d:case', order: 1000100, text: old.content[0].text, interpolate: false })
    await h.commit()
    dispose()
    registerCaseContext(h.ctx)
    await h.commit()
    const effective = h.state().sections.find(s => s.name === 'helm-d:case')
    assert.ok(effective === undefined || effective.text === '')
  })
  } else {
    console.log('  note: host exposes no Session.create; serialized-section harness skipped')
  }

  if (typeof ToolsService.prototype.resolve === 'function') {
    await report.check('real tool resolution restricts only the owner, promotes, propagates failures and disposes safely', async () => {
      const ctx = new Context()
      const prompt = new SystemPrompt(ctx, SystemPrompt.Config({ includeHarnessIdentity: false }))
      const tools = new ToolsService(ctx)
      const names = ['pwsh', 'read', 'route_task', 'read_reference', 'glob']
      for (const name of names) tools.register({ name, description: name, parameters: {}, output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] }, execute: async () => 'ok' })
      tools.setExecutor({ describe: defs => ({ schemas: defs.map(d => ({ name: d.name, description: d.description, parameters: { type: 'object', properties: {} } })) }) })
      const raw = tools[Symbol.for('cordis.original')] ?? tools
      const original = raw.resolve
      const mount = () => {
        const handlers = new Map()
        applyBootstrapFilter({ tools: ctx.tools, on: (name, callback) => { const list = handlers.get(name) ?? []; list.push(callback); handlers.set(name, list) } }, { shellTools: ['pwsh'], commonTools: ['read', 'route_task', 'read_reference'], promoteOn: 'either' })
        return (name, payload) => { for (const callback of handlers.get(name) ?? []) callback(payload) }
      }
      const first = mount()
      const second = mount()
      const events = []
      const owner = { id: 'tool-owner', session: { id: 'tool-owner', snapshotEvents: () => events } }
      const other = { id: 'other', session: { snapshotEvents: () => [] } }
      first('agent/created', { agent: owner })
      const signal = new AbortController().signal
      const selection = await tools.resolve({ agent: owner, signal })
      const assembled = await prompt.assemble({ scope: owner, agent: owner, toolSet: selection })
      assert.deepEqual(new Set(assembled.tools.map(t => t.name)), new Set(names.filter(n => n !== 'glob')))
      const unrelated = await tools.resolve({ agent: other, signal })
      assert.equal(unrelated.view(other).size, names.length)
      assert.equal(selection.view(other).size, 0, 'selection must retain its original scope boundary')
      const child = { id: 'child', session: { header: { delegationDepth: 1 }, snapshotEvents: () => [] } }
      first('agent/created', { agent: child })
      const childSelection = await tools.resolve({ agent: child, signal })
      assert.equal(childSelection.view(child).size, names.length)
      childSelection.dispose()
      second('dispose')
      assert.notEqual(raw.resolve, original, 'disposing another mount must keep the owner filter')
      events.push({ type: 'tool/call', data: { name: 'read_reference', arguments: '{}' } })
      const promoted = await tools.resolve({ agent: owner, signal })
      assert.equal(promoted.view(owner).size, names.length)
      selection.dispose()
      assert.equal(selection.view(owner).size, 0)
      const aborted = new AbortController()
      aborted.abort(new Error('audit cancellation'))
      await assert.rejects(() => tools.resolve({ agent: owner, signal: aborted.signal }), /audit cancellation/)
      first('dispose')
      assert.equal(raw.resolve, original)
      promoted.dispose()
      unrelated.dispose()
    })
  } else {
    await report.check('real per-agent restrictions anchor the owner, promote and dispose safely', async () => {
      const { createScope } = await import(pathToFileURL(hostRequire.resolve('@deepseek-ai/dsh-scope')))
      const { NativeToolRegistry, ToolStep } = await import(pathToFileURL(hostRequire.resolve('@deepseek-ai/dsh-tools/pipeline')))
      const ctx = new Context()
      const prompt = new SystemPrompt(ctx, SystemPrompt.Config({ includeHarnessIdentity: false }))
      const tools = new ToolsService(ctx)
      tools.setRoot(new NativeToolRegistry())
      const names = ['pwsh', 'read', 'route_task', 'read_reference', 'glob']
      for (const name of names) tools.register({ name, description: name, parameters: {}, output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] }, execute: async () => 'ok' })
      const handlers = new Map()
      applyBootstrapFilter({ tools: ctx.tools, on: (name, callback) => { const list = handlers.get(name) ?? []; list.push(callback); handlers.set(name, list) } }, { shellTools: ['pwsh'], commonTools: ['read', 'route_task', 'read_reference'], promoteOn: 'either' })
      const emit = (name, ...args) => { for (const callback of handlers.get(name) ?? []) callback(...args) }
      const events = []
      const owner = { id: 'tool-owner', session: { id: 'tool-owner', snapshotEvents: () => events } }
      const other = { id: 'other', session: { id: 'other', snapshotEvents: () => [] } }
      const ownerScope = createScope(ctx, owner)
      const otherScope = createScope(ctx, other)
      owner.ctx = ownerScope.ctx
      other.ctx = otherScope.ctx
      try {
        emit('agent/created', { agent: owner })
        const visible = (agent) => new Set(tools.getAll(agent).map(d => d.name))
        assert.deepEqual(visible(owner), new Set(['pwsh', 'read', 'route_task', 'read_reference']))
        assert.equal(visible(other).size, names.length, 'another agent is untouched')
        const step = ToolStep.capture(tools, owner)
        const assembled = await prompt.assemble({ scope: owner, agent: owner, toolStep: step })
        assert.deepEqual(new Set(assembled.tools.map(t => t.name)), new Set(['pwsh', 'read', 'route_task', 'read_reference']))
        events.push({ type: 'tool/call', data: { name: 'read_reference', arguments: '{}' } })
        emit('session/event', owner.session, events[0])
        assert.equal(visible(owner).size, names.length, 'promotion lifts the restriction')
      } finally {
        emit('dispose')
        await ownerScope.dispose()
        await otherScope.dispose()
      }
    })
  }
} finally {
  const target = join(tmpdir(), home.slice(dirname(home).length + 1))
  assert.equal(target, home)
  assert.ok(home.startsWith(join(tmpdir(), 'helmd-host-contract-')))
  rmSync(home, { recursive: true, force: true })
}
report.finish()
