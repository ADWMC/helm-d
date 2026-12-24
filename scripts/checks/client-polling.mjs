import assert from 'node:assert/strict'
import vm from 'node:vm'

// Execute the original component with controlled hooks, timers and transport;
// this checks effect lifecycle behavior without pretending to be a host browser.
export function clientHarness(source, component = 'Panel', services = {}) {
  const state = [], refs = [], effects = [], pending = [], timers = new Map(), timeouts = new Map()
  let cursor = 0, nextTimer = 0, jobs = []
  const React = {
    createElement(type, props, ...children) { return { type, props, children } },
    useState(initial) {
      const index = cursor++
      if (!(index in state)) state[index] = initial
      return [state[index], value => { state[index] = typeof value === 'function' ? value(state[index]) : value }]
    },
    useRef(initial) { const index = cursor++; return refs[index] ??= { current: initial } },
    useMemo(factory) { cursor++; return factory() },
    useEffect(fn, deps) {
      const index = cursor++, old = effects[index]
      if (!old || deps.some((value, n) => !Object.is(value, old.deps[n]))) jobs.push(() => {
        old?.cleanup?.(); effects[index] = { deps, cleanup: fn() }
      })
    },
  }
  const context = {
    AbortController,
    URL,
    setInterval(fn) { const id = ++nextTimer; timers.set(id, fn); return id },
    clearInterval(id) { timers.delete(id) },
    setTimeout(fn) { const id = ++nextTimer; timeouts.set(id, fn); return id },
    clearTimeout(id) { timeouts.delete(id) },
    fetch(url, options) { return new Promise((resolve, reject) => pending.push({ url, options, signal: options?.signal, resolve, reject })) },
  }
  context.window = { __ModuleLoader__: { load(spec) { if (spec.id === '@adwmc/helm-d') context.plugin = spec.factory(() => React) } } }
  vm.runInNewContext(source.replace('exports.apply = function apply(ctx) {', 'exports.apply = function apply(ctx) { Object.assign(globalThis, { Panel: HelmdWorkbenchPanel, CaseTab, ToolsTab, SettingsTab, SettingsNumber, HelmdGatePanel, HelmdPresetCapsuleButton, HelmdMark, safeExternalUrl });'), context)
  context.plugin.apply({ slots: { inject() {} }, ...services })
  return {
    pending, timers, timeouts, state, context,
    render(sessionId) {
      cursor = 0; jobs = []
      const tree = context[component](typeof sessionId === 'object' ? sessionId : { sessionId })
      jobs.forEach(run => run())
      return tree
    },
    unmount() { effects.forEach(effect => effect?.cleanup?.()) },
    resolve(requests, sessionId) {
      for (const req of requests) req.resolve({ ok: true, json: async () => ({ ok: true, data:
        req.url.includes('/case?') ? { active: true, name: sessionId, hypotheses: [] }
          : req.url.includes('/tools') || req.url.includes('/findings') || req.url.includes('/evidence') ? [] : null }) })
    },
  }
}

const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve() }

export async function checkClientPolling(report, source) {
  await report.check('session props changes clear old data, abort requests and ignore late responses', async () => {
    const app = clientHarness(source)
    app.render('session-A')
    const first = app.pending.splice(0)
    app.resolve(first, 'session-A'); await settle()
    assert.equal(app.state[0].caseData.name, 'session-A')
    app.render('session-A')
    assert.equal(app.pending.length, 0, 'unchanged props must not reinstall polling')
    app.timers.values().next().value()
    const delayed = app.pending.splice(0)
    app.render('session-B')
    assert.equal(app.state[0].sessionId, 'session-B')
    assert.equal(app.state[0].caseData, undefined, 'old case must clear before the new response')
    assert.ok(delayed.every(req => req.signal?.aborted), 'session cleanup must abort old requests')
    const next = app.pending.splice(0)
    assert.equal(next.filter(req => req.url.includes('sessionId=session-B')).length, 4)
    app.resolve(next, 'session-B'); await settle()
    app.resolve(delayed, 'session-A'); await settle()
    assert.equal(app.state[0].caseData.name, 'session-B', 'late old responses must not overwrite the current case')
    assert.equal(app.timers.size, 1)
    app.unmount()
    assert.equal(app.timers.size, 0)
    assert.ok(next.every(req => req.signal.aborted))
  })

  await report.check('overlapping polls ignore stale results and network failure preserves the same-session data', async () => {
    const app = clientHarness(source)
    app.render('session-A')
    const first = app.pending.splice(0)
    app.timers.values().next().value()
    const second = app.pending.splice(0)
    assert.ok(first.every(req => req.signal?.aborted))
    app.resolve(second, 'newer result'); await settle()
    app.resolve(first, 'older result'); await settle()
    assert.equal(app.state[0].caseData.name, 'newer result')
    app.timers.values().next().value()
    app.pending.splice(0).forEach(req => req.reject(new Error('offline')))
    await settle()
    assert.equal(app.state[0].caseData.name, 'newer result')
    assert.equal(app.state[3], 9, 'each failed endpoint must remain visible')
    app.unmount()
  })
  await report.check('one failed or non-JSON endpoint preserves its old data and accepts other fresh results', async () => {
    const app = clientHarness(source)
    app.render('A'); app.resolve(app.pending.splice(0), 'old'); await settle()
    app.timers.values().next().value()
    const next = app.pending.splice(0)
    next.find(req => req.url.includes('/case?')).resolve({ ok: true, json: async () => { throw new Error('HTML fallback') } })
    app.resolve(next.filter(req => !req.url.includes('/case?')), 'fresh'); await settle()
    assert.equal(app.state[0].caseData.name, 'old')
    assert.equal(app.state[3], 1)
    assert.equal(app.timeouts.size, 0)
    app.unmount()
  })
  await report.check('a profile switch prevents an older in-flight poll from restoring the old profile', async () => {
    const app = clientHarness(source)
    let tree = app.render('A')
    const delayed = app.pending.splice(0)
    const walk = n => !n || typeof n !== 'object' ? [] : [n, ...(n.children ?? []).flat(Infinity).flatMap(walk)]
    walk(tree).find(n => n.type?.name === 'ProfileTab').props.onSwitch('stealth')
    const post = app.pending.shift()
    assert.equal(post.options.method, 'POST')
    post.resolve({ ok: true, json: async () => ({ ok: true, data: { activeId: 'stealth', profiles: [] } }) })
    await settle()
    app.resolve(delayed, 'old snapshot'); await settle()
    assert.equal(app.state[0].profile.activeId, 'stealth')
    app.unmount()
  })
}
