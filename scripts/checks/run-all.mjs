// Runner: execute every `*.check.mjs` in this directory, in name order, and exit non-zero
// if any failed. One responsibility: run the check set — adding a check must not require
// editing package.json or this file.
import { spawnSync } from 'node:child_process'
import { readdirSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const checks = readdirSync(import.meta.dirname).filter((name) => name.endsWith('.check.mjs')).sort()
if (checks.length === 0) {
  console.log('checks: none found')
  process.exit(0)
}

let failed = 0
let skipped = 0
const home = mkdtempSync(join(tmpdir(), 'helmd-checks-'))
try {
  for (const check of checks) {
    const dshHome = join(home, check)
    mkdirSync(dshHome)
    const result = spawnSync(process.execPath, [join(import.meta.dirname, check)], { stdio: 'inherit', env: { ...process.env, DSH_HOME: dshHome } })
    if (result.status === 3) skipped += 1
    else if (result.status !== 0) failed += 1
  }
} finally {
  rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
}

const ran = checks.length - skipped
console.log(failed === 0
  ? `checks: ${ran}/${checks.length} PASS${skipped > 0 ? `, ${skipped} SKIPPED` : ''}`
  : `checks: ${failed}/${checks.length} FAILED${skipped > 0 ? `, ${skipped} SKIPPED` : ''}`)
process.exit(failed === 0 ? 0 : 1)
