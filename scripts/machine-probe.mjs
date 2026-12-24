import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'

export const name = 'helmd-machine-probe'
export const inject = ['sessionController', 'agentPresets']

// Loaded only into the throwaway host, never shipped with helm-d.
export async function apply(ctx) {
  const results = []
  try {
    const { agent, agentPreset } = await ctx.sessionController.agents.createSession({
      cwd: process.env.HELMD_MACHINE_WORKSPACE, agentPreset: 'helmd',
    })
    assert.equal(agentPreset, 'helmd')
    results.push('preset-session')
    const inventory = await ctx.agentPresets.compositionInventory()
    const preset = inventory.find(item => item.id === 'helmd')
    assert.ok(preset && !preset.broken, preset?.broken ?? 'preset missing')
    const enabled = preset.rows.filter(row => row.enabled === true)
    assert.ok(enabled.length > 0)
    assert.ok(enabled.every(row => row.fiberState === 2), JSON.stringify(enabled.filter(row => row.fiberState !== 2)))
    results.push('preset-enabled-rows-active')
    const tools = agent.ctx.get('tools')
    const signal = new AbortController().signal
    const modelSelection = { provider: 'machine-no-provider', model: 'machine-no-model' }
    const selection = typeof tools.resolve === 'function'
      ? await tools.resolve({ agent, signal, modelSelection }) : null
    const view = selection?.view(agent) ?? new Map(tools.getAll(agent).map(tool => [tool.name, tool]))
    const names = [...view.keys()].sort()
    assert.deepEqual(names, [process.platform === 'win32' ? 'pwsh' : 'bash', 'read', 'route_task', 'read_reference'].sort())
    results.push('cold-four-tools')
    const shell = view.get(process.platform === 'win32' ? 'pwsh' : 'bash')
    const shellResult = await shell.execute({ command: process.platform === 'win32' ? "Write-Output 'helmd-host-shell-ok'" : "printf 'helmd-host-shell-ok\\n'", description: 'Verify isolated host shell execution', timeoutMs: 10000 }, { agent, signal: AbortSignal.timeout(20000) })
    assert.match(typeof shellResult === 'string' ? shellResult : JSON.stringify(shellResult), /helmd-host-shell-ok/)
    if (typeof shellResult === 'object' && shellResult !== null && 'exitCode' in shellResult) assert.equal(shellResult.exitCode, 0)
    results.push('real-shell-execution')
    const execute = async (name, args) => {
      const tool = view.get(name)
      assert.ok(tool, `missing ${name}`)
      return tool.execute(args, { agent, signal })
    }
    const route = await execute('route_task', { hint: 'list project files' })
    assert.ok(typeof route === 'string' && route.length > 0)
    const reference = await execute('read_reference', { path: 'index.md' })
    assert.ok(typeof reference === 'string' && reference.length > 100 && !reference.startsWith('REJECTED'))
    results.push('route-and-sealed-reference')
    const assembly = await agent.ctx.get('systemPrompt').assemble({ agent, session: agent.session, scope: agent, toolSet: selection ?? tools, modelSelection })
    assert.ok(assembly.sections.some(s => s.name === 'helm-d:persona' && s.text.length > 0))
    assert.ok(assembly.sections.some(s => s.name === 'helm-d:case' && Number.isFinite(s.order)))
    results.push('dynamic-assembly')
    selection?.dispose()
    agent.session.append([['tool/call', { turn: 1, step: 1, callId: 'machine-route', name: 'route_task', arguments: '{}' }]])
    const promoted = typeof tools.resolve === 'function'
      ? await tools.resolve({ agent, signal, modelSelection }) : null
    const all = promoted?.view(agent) ?? new Map(tools.getAll(agent).map(tool => [tool.name, tool]))
    assert.ok(all.has('begin_case'), 'first tool event must promote the agent')
    const call = (name, args) => all.get(name).execute(args, { agent, signal })
    assert.match(await call('begin_case', { goal: 'verify local evidence workflow', root: process.env.HELMD_MACHINE_WORKSPACE, force: true }), /case opened:/)
    assert.match(await call('save_evidence', { label: 'machine', content: 'local functional smoke evidence' }), /E-\d+/)
    assert.match(await call('record_finding', { title: 'invalid reference', severity: 'info', detail: 'negative test', evidence_ids: ['E-999999'], repro_cmd: 'node --version' }), /REJECTED/)
    assert.match(await call('case_status', {}), /local evidence workflow/)
    promoted?.dispose()
    results.push('promotion-case-evidence-negative-gate')
    writeFileSync(process.env.HELMD_MACHINE_PROBE, JSON.stringify({ status: 'PASS', results, modelRequested: false }))
  } catch (error) {
    writeFileSync(process.env.HELMD_MACHINE_PROBE, JSON.stringify({ status: 'FAIL', results, error: String(error), stack: error.stack }))
  }
}
