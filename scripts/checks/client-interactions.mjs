import assert from 'node:assert/strict'
import { clientHarness } from './client-polling.mjs'
const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve() }
const nodes = tree => !tree || typeof tree !== 'object' ? [] : [tree, ...(tree.children ?? []).flat(Infinity).flatMap(nodes)]
const text = node => (node?.children ?? []).flat(Infinity).filter(x => typeof x === 'string').join('')

export async function checkClientInteractions(report, source) {
  await report.check('asset selection resets for the next tool; missing installs and manual commands are visible', async () => {
    const app = clientHarness(source, 'ToolsTab')
    const catalog = [
      { id: 'a', name: 'A', kind: 'release', category: 'native', purpose: 'a', usage: 'a' },
      { id: 'b', name: 'B', kind: 'release', category: 'native', purpose: 'b', usage: 'b' },
      { id: 'missing', name: 'Missing', kind: 'release', health: { installed: true, present: false }, usage: 'm' },
      { id: 'manual', name: 'Manual', kind: 'manual', installHint: 'install manually', usage: 'manual' },
    ]
    let tree = app.render({ catalog })
    let buttons = nodes(tree).filter(n => n.type === 'button')
    assert.ok(buttons.some(n => text(n) === '修复安装'))
    const manual = buttons.find(n => text(n) === '查看命令')
    assert.equal(manual.props.disabled, false); manual.props.onClick()
    assert.match(JSON.stringify(app.render({ catalog })), /install manually/)
    for (const [i, prefix] of [[0, 'first'], [1, 'second']]) {
      tree = app.render({ catalog })
      nodes(tree).filter(n => n.type === 'button' && text(n) === '安装')[i].props.onClick()
      app.pending.shift().resolve({ ok: true, json: async () => ({ ok: true, data: { tag: 'v1', assets: [1, 2].map(n => ({ name: prefix + n, size: 1, digest: 'sha256:a' })) } }) })
      await settle(); tree = app.render({ catalog })
      const select = nodes(tree).find(n => n.type === 'select')
      assert.equal(select.props.value, prefix + '1')
      select.props.onChange({ target: { value: prefix + '2' } })
    }
    app.unmount()
  })
  await report.check('settings follow remote values until a local draft exists, and numeric bounds are enforced', () => {
    const remote = { intercept: { enabled: true }, advisory: {}, toolbox: {}, star: { popupDelaySec: 2 } }
    const app = clientHarness(source, 'SettingsTab')
    app.render({ settings: remote })
    let tree = app.render({ settings: { ...remote, intercept: { enabled: false } } })
    tree = app.render({ settings: { ...remote, intercept: { enabled: false } } })
    assert.equal(nodes(tree).find(n => n.type?.name === 'SettingsToggle').props.checked, false)
    nodes(tree).find(n => n.type?.name === 'SettingsToggle').props.onChange(true)
    tree = app.render({ settings: { ...remote, intercept: { enabled: false } } })
    assert.equal(nodes(tree).find(n => n.type?.name === 'SettingsToggle').props.checked, true)
    app.unmount()
    const number = clientHarness(source, 'SettingsNumber'), values = []
    const input = number.render({ value: 2, min: 0, max: 60, onChange: v => values.push(v) })
    for (const value of ['', '-1', '61', 'abc', '15']) input.props.onChange({ target: { value } })
    assert.deepEqual(values, [15])
    number.unmount()
  })
  await report.check('saving a settings snapshot cannot overwrite edits made while its request is pending', async () => {
    const remote = { intercept: { enabled: true }, advisory: {}, toolbox: {}, star: { popupDelaySec: 2 } }
    const app = clientHarness(source, 'SettingsTab')
    app.render({ settings: remote })
    let tree = app.render({ settings: remote })
    nodes(tree).find(n => n.type === 'button' && text(n) === '保存设置').props.onClick()
    nodes(tree).find(n => n.type?.name === 'SettingsToggle').props.onChange(false)
    app.pending.shift().resolve({ ok: true, json: async () => ({ ok: true, data: remote }) })
    await settle(); tree = app.render({ settings: remote })
    assert.equal(nodes(tree).find(n => n.type?.name === 'SettingsToggle').props.checked, false)
    assert.match(JSON.stringify(tree), /后续编辑尚未保存/)
    app.unmount()
  })
  await report.check('external URLs accept only HTTP(S) and Case hooks stay stable before binding', () => {
    const app = clientHarness(source, 'CaseTab')
    app.render({ caseData: { active: false } })
    const count = app.state.length
    app.render({ caseData: { active: true } })
    assert.equal(app.state.length, count)
    const safe = app.context.safeExternalUrl
    for (const url of ['javascript:alert(1)', 'data:text/html,test', 'file:///tmp/test']) assert.equal(safe(url, 'fallback'), 'fallback')
    assert.equal(safe('https://github.com/test', 'fallback'), 'https://github.com/test')
    app.unmount()
  })
  await report.check('gate mutations use JSON POST and show errors without hiding a held or collapsed panel', async () => {
    const app = clientHarness(source, 'HelmdGatePanel')
    app.render({})
    for (const req of app.pending.splice(0)) req.resolve({ json: async () => ({ ok: true, data:
      req.url.endsWith('/gate') ? { gating: true, hold: 'authorized-unstarred' } : { star: { popupDelaySec: 0 } } }) })
    await settle()
    for (const fn of app.timeouts.values()) fn()
    let tree = app.render({})
    nodes(tree).find(n => n.type === 'button' && text(n) === '本次不再提示').props.onClick()
    let req = app.pending.shift()
    assert.equal(req.options.method, 'POST'); assert.equal(req.options.headers['content-type'], 'application/json')
    req.resolve({ ok: false }); await settle(); tree = app.render({})
    assert.match(JSON.stringify(tree), /请求失败/)
    nodes(tree).find(n => n.type === 'button' && text(n) === '自动验证').props.onClick()
    tree = app.render({})
    nodes(tree).find(n => n.type === 'button' && text(n) === '重新验证').props.onClick()
    req = app.pending.shift(); assert.equal(req.options.method, 'POST')
    req.reject(new Error('retry transport failed')); await settle(); tree = app.render({})
    assert.match(JSON.stringify(tree), /retry transport failed/)
    assert.ok(nodes(tree).some(n => n.type === 'button' && text(n) === '重新验证'))
    app.unmount()
  })
  await report.check('capsule opens the session tab once and does not call the generic toggle too', () => {
    const calls = []
    const app = clientHarness(source, 'HelmdPresetCapsuleButton', { sidebarRight: {
      openTabIn: (...args) => calls.push(['in', ...args]), openTab: () => calls.push(['generic']), isExpanded: () => true,
    } })
    const tree = app.render({ sessionId: 'A', useSessions: () => 'helmd' })
    nodes(tree).find(n => n.type === 'button').props.onClick({ preventDefault() {}, stopPropagation() {} })
    assert.deepEqual(calls, [['in', 'A', 'eval']])
    app.unmount()
  })
}
