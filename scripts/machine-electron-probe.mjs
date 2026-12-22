import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

// Run with ELECTRON_RUN_AS_NODE=1 using the actual desktop executable.
assert.ok(process.versions.electron, 'a real Electron runtime is required')
const [pkg, oldPreset, output] = process.argv.slice(2).map(value => resolve(value))
for (const key of ['DSH_HOST_STANDARD_YML', 'DSH_DESKTOP_APP_ASAR', 'DSH_NODE_MODULES']) delete process.env[key]
process.env.DSH_HOME = join(output, 'home')
process.env.HELMD_PRESET_PATCH = join(output, 'preset.patch.yml')
copyFileSync(oldPreset, process.env.HELMD_PRESET_PATCH)
const report = { electron: process.versions.electron, node: process.version, executable: process.execPath, modelRequested: false }
try {
  const { evaluateHealth } = await import(pathToFileURL(join(pkg, 'dist/health.js')))
  const health = evaluateHealth()
  assert.equal(health.status, 'OK', JSON.stringify(health))
  assert.match(health.hostPath, /app\.asar!/)
  assert.match(health.autoHeal, /HOST_UPGRADED.*OK/)
  const first = readFileSync(process.env.HELMD_PRESET_PATCH, 'utf8')
  assert.ok(!first.includes('id: tool-office'))
  assert.ok(readFileSync(`${process.env.HELMD_PRESET_PATCH}.bak`).equals(readFileSync(oldPreset)))
  const second = evaluateHealth()
  assert.equal(second.status, 'OK')
  assert.equal(readFileSync(process.env.HELMD_PRESET_PATCH, 'utf8'), first)
  report.health = health
  const generated = join(output, 'direct.patch.yml')
  const child = spawnSync(process.execPath, [join(pkg, 'scripts/gen-preset.mjs'), '--out', generated], { env: process.env, encoding: 'utf8', timeout: 60000, windowsHide: true })
  assert.equal(child.status, 0, child.stderr)
  assert.equal(readFileSync(generated, 'utf8'), first)
  report.status = 'PASS'
  report.checks = ['real-electron-asar', 'old-snapshot-auto-heal', 'backup', 'repeat-idempotent', 'packaged-generator']
} catch (error) {
  report.status = 'FAIL'; report.error = String(error); process.exitCode = 1
} finally {
  writeFileSync(join(output, 'report.json'), JSON.stringify(report, null, 2))
  console.log(JSON.stringify(report))
}
