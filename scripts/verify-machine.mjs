import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs'
import { createServer } from 'node:net'
import { resolve, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'

const args = process.argv.slice(2)
function option(name) {
  const index = args.indexOf(name)
  assert.ok(index >= 0 && args[index + 1], `required ${name}`)
  return resolve(args[index + 1])
}
const host = option('--host')
const artifact = option('--artifact')
const output = option('--output')
mkdirSync(output, { recursive: true })
const run = mkdtempSync(join(output, 'run-'))
const workspace = join(run, 'workspace')
mkdirSync(workspace)
const entry = join(host, 'node_modules/@deepseek-ai/dsh/lib/bin.js')
assert.ok(existsSync(entry), 'host must be an independently installed dsh prefix')
const version = JSON.parse(readFileSync(join(host, 'node_modules/@deepseek-ai/dsh/package.json'))).version
const env = { ...process.env }
for (const key of Object.keys(env)) {
  if (/^(DSH_|HELMD_|ELECTRON_)/i.test(key)) delete env[key]
}
Object.assign(env, {
  DSH_HOME: join(run, 'home'), HELMD_TOOLS_DIR: join(run, 'tools'),
  HELMD_MACHINE_WORKSPACE: workspace, HELMD_MACHINE_PROBE: join(run, 'probe.json'),
  npm_config_store_dir: join(run, 'store'), npm_config_package_import_method: 'copy',
})
const report = { host: version, node: process.version, artifact, sha256: createHash('sha256').update(readFileSync(artifact)).digest('hex'), run, stages: [], modelRequested: false }
const redact = text => text.replace(/(https?:\/\/[^\s?#]+)[?#][^\s]+/g, '$1?<redacted>').replace(/(Bearer\s+)[^\s]+/gi, '$1<redacted>')
async function stop(child) {
  if (child.exitCode !== null || child.signalCode !== null) return
  const exited = once(child, 'exit')
  child.kill()
  await Promise.race([exited, delay(5000)])
  assert.ok(child.exitCode !== null || child.signalCode !== null, 'owned host did not exit')
}
async function command(argv, label) {
  if (argv[0] === 'plugin') argv = [...argv, `--store-dir=${join(run, 'store')}`, '--package-import-method=copy']
  const child = spawn(process.execPath, [entry, ...argv], { cwd: workspace, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
  let logs = ''
  child.stdout.on('data', data => { logs += data })
  child.stderr.on('data', data => { logs += data })
  const timer = setTimeout(() => child.kill(), 240000)
  try {
    const [code] = await once(child, 'exit')
    writeFileSync(join(run, `${label}.log`), redact(logs))
    assert.equal(code, 0, `${label} failed; see ${label}.log`)
  } finally { clearTimeout(timer); await stop(child) }
}
let server
try {
  if (args.includes('--previous-artifact')) {
    await command(['plugin', '--profile', 'web', 'add', option('--previous-artifact')], 'install-previous')
  }
  await command(['plugin', '--profile', 'web', 'add', artifact], 'install')
  report.stages.push({ name: 'isolated-install', status: 'PASS' })
  if (args.includes('--old-preset')) {
    const target = join(env.DSH_HOME, 'profiles/web/node_modules/@adwmc/helm-d/preset.generated.patch.yml')
    // Break any package-manager hardlink before seeding a stale snapshot.
    unlinkSync(target)
    writeFileSync(target, readFileSync(option('--old-preset')))
  }
  for (const phase of ['cold', 'restart']) {
    if (existsSync(env.HELMD_MACHINE_PROBE)) unlinkSync(env.HELMD_MACHINE_PROBE)
    const portServer = createServer()
    portServer.listen(0, '127.0.0.1')
    await once(portServer, 'listening')
    const port = portServer.address().port
    await new Promise(resolve => portServer.close(resolve))
    const patch = join(run, 'probe.patch.yml')
    writeFileSync(patch, `- insert:\n    - id: helmd-machine-probe\n      name: ${JSON.stringify(pathToFileURL(join(import.meta.dirname, 'machine-probe.mjs')).href)}\n`)
    server = spawn(process.execPath, [entry, '--profile', 'web', '--patch', patch, '--no-open', '--port', String(port)], { cwd: workspace, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    let logs = ''
    server.stdout.on('data', data => { logs += data })
    server.stderr.on('data', data => { logs += data })
    try {
      let url
      const deadline = Date.now() + 120000
      while (Date.now() < deadline) {
        assert.equal(server.exitCode, null, 'host exited during startup')
        url = logs.match(new RegExp(`http://127\\.0\\.0\\.1:${port}/\\?[^\\s]+`))?.[0]
        if (url && existsSync(env.HELMD_MACHINE_PROBE)) break
        await delay(250)
      }
      assert.ok(url, 'authenticated local entry not announced')
      assert.ok(existsSync(env.HELMD_MACHINE_PROBE), 'diagnostic plugin timed out')
      const probe = JSON.parse(readFileSync(env.HELMD_MACHINE_PROBE))
      let needsRestart = false
      const login = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(10000) })
      assert.equal(login.status, 303)
      const cookie = login.headers.getSetCookie().map(value => value.split(';')[0]).join('; ')
      assert.ok(cookie)
      for (const endpoint of ['health', 'tools', 'tools/catalog', 'profile', 'settings', 'intercept']) {
        const response = await fetch(`http://127.0.0.1:${port}/api/helmd/${endpoint}`, { headers: { cookie }, signal: AbortSignal.timeout(10000) })
        assert.equal(response.status, 200, endpoint)
        const body = await response.json()
        if (endpoint === 'health') {
          const health = body.data ?? body
          assert.equal(health.status, 'OK')
          report.health = health
          report.healthByPhase ??= {}
          report.healthByPhase[phase] = health
          needsRestart = phase === 'cold' && probe.status === 'FAIL' && /^healed .*HOST_UPGRADED.*OK/.test(health.autoHeal)
          if (phase === 'cold' && args.includes('--old-preset')) assert.match(health.autoHeal, /HOST_UPGRADED.*OK/)
        }
        report.stages.push({ name: `${phase}/api/${endpoint}`, status: 'PASS' })
      }
      report.stages.push({ name: `${phase}/real-host-probe`, ...probe, ...(needsRestart ? { status: 'RESTART_REQUIRED', reason: 'health confirms regenerated preset; restart probe required' } : {}) })
      if (!needsRestart) assert.equal(probe.status, 'PASS', probe.error)
      if (!needsRestart) assert.ok(!logs.includes('never started'), 'startup contains inactive plugin')
    } finally { writeFileSync(join(run, `${phase}-host.log`), redact(logs)); await stop(server); server = undefined }
  }
  report.status = 'PASS'
} catch (error) {
  report.status = 'FAIL'
  report.error = redact(String(error))
  process.exitCode = 1
} finally {
  if (server) {
    try { await stop(server) } catch (error) { report.status = 'FAIL'; report.cleanupError = String(error); process.exitCode = 1 }
  }
  writeFileSync(join(run, 'report.json'), JSON.stringify(report, null, 2))
  console.log(JSON.stringify(report))
}
