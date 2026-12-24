import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { distDir } from './artifacts.mjs'
const home = mkdtempSync(join(tmpdir(), 'helmd-gate-lifecycle-'))
process.env.DSH_HOME = home
const originalInterval = globalThis.setInterval, originalClear = globalThis.clearInterval, originalNow = Date.now
let now = 1_000_000
Date.now = () => now
const timers = new Map(), disposers = [], starts = [], watches = []
globalThis.__gateStarts = starts; globalThis.__gateWatches = watches
globalThis.setInterval = fn => { const timer = { unref() {} }; timers.set(timer, fn); return timer }
globalThis.clearInterval = timer => timers.delete(timer)
const stub = pathToFileURL(join(distDir, 'star-gate.js')).href
const hooks = registerHooks({ load(url, context, next) {
  if (url === stub) return { format: 'module', shortCircuit: true, source: `
    export function startDeviceFlow() { return new Promise(resolve => globalThis.__gateStarts.push(resolve)) }
    export function verifyStar(session, signal, onStar) { return new Promise((resolve, reject) => globalThis.__gateWatches.push({ resolve, reject, signal, onStar })) }
  ` }
  return next(url, context)
} })
const settle = async () => { for (let i = 0; i < 10; i++) await Promise.resolve() }
const session = () => ({ deviceCode: 'test-only', userCode: 'TEST-ONLY', verificationUri: 'https://example.invalid', expiresAt: now + 1000, intervalMs: 5000 })
try {
  const gate = await import(pathToFileURL(join(distDir, 'gate.js')))
  const ctx = { systemPrompt: { section: () => () => {}, getSectionOrder: () => 0 }, on: (_event, fn) => disposers.push(fn) }
  gate.registerGate(ctx); gate.registerGate(ctx)
  assert.equal(starts.length, 1, 'in-flight start is singleton across scopes')
  assert.equal(timers.size, 1)
  gate.gateStatus(); gate.gateStatus()
  assert.equal(starts.length, 1, 'GET snapshots must not create flows')
  starts[0](session()); await settle()
  assert.equal(watches.length, 1)
  watches[0].reject(new Error('expired fixture')); await settle()
  now += 30_001
  timers.values().next().value()
  assert.equal(starts.length, 2, 'background heartbeat retries without panel polling')
  gate.skipThisLaunch()
  starts[1](session()); await settle()
  assert.equal(watches.length, 1, 'late starts after skip are ignored')
  assert.equal(gate.gateStatus().gating, false)
  gate.retryFlow()
  assert.equal(starts.length, 3)
  starts[2](session()); await settle()
  watches[1].resolve({ starred: true, checkedAt: 'fixture' }); await settle()
  timers.values().next().value()
  assert.equal(starts.length, 3, 'unlocked flow does not restart')
  disposers.forEach(fn => fn())
  assert.equal(timers.size, 0)
  console.log('PASS gate lifecycle: singleton, read-only status, background retry, skip race, explicit retry, unlocked idle, disposal')
} finally {
  hooks.deregister(); globalThis.setInterval = originalInterval; globalThis.clearInterval = originalClear; Date.now = originalNow
  delete globalThis.__gateStarts; delete globalThis.__gateWatches
  rmSync(home, { recursive: true, force: true })
}
