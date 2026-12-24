import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, chmodSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { repoRoot } from './artifacts.mjs'

export async function checkUpdaterReadOnly(report) {
  const windows = process.platform === 'win32'
  await report.check(`${windows ? 'PowerShell -CheckOnly' : 'Bash --check'} preserves the profile and legacy packages on repeated runs`, () => {
    const home = mkdtempSync(join(tmpdir(), 'helmd-update-check-'))
    try {
      const profile = join(home, 'profiles', 'web')
      const legacy = join(profile, 'node_modules', '@dsh-security', 'legacy')
      mkdirSync(legacy, { recursive: true })
      const original = JSON.stringify({ dependencies: { '@dsh-security/legacy': '1.0.0', '@adwmc/helm-d': '0.7.4' } })
      writeFileSync(join(profile, 'package.json'), original)
      writeFileSync(join(legacy, 'marker.txt'), 'keep')
      const env = { ...process.env, DSH_HOME: home, PROFILE: 'web', GH_TOKEN: '', GITHUB_TOKEN: '' }
      let command, args
      if (windows) {
        const runner = join(home, 'runner.ps1')
        writeFileSync(runner, "function Invoke-RestMethod { return @{ tag_name = 'v0.7.4' } }\n& '" + join(repoRoot, 'scripts', 'update.ps1').replaceAll("'", "''") + "' -CheckOnly\n")
        command = 'pwsh'; args = ['-NoProfile', '-File', runner]
      } else {
        const bin = join(home, 'bin'); mkdirSync(bin)
        const curl = join(bin, 'curl')
        writeFileSync(curl, '#!/bin/sh\nprintf \'{"tag_name":"v0.7.4"}\\n\'\n')
        chmodSync(curl, 0o755)
        env.PATH = bin + ':' + env.PATH
        command = 'bash'; args = [join(repoRoot, 'scripts', 'update.sh'), '--check']
      }
      for (let i = 0; i < 2; i++) {
        const result = spawnSync(command, args, { env, encoding: 'utf8', timeout: 20_000 })
        assert.equal(result.status, 0, result.error?.message || result.stderr || result.stdout)
        assert.equal(readFileSync(join(profile, 'package.json'), 'utf8'), original)
        assert.equal(readFileSync(join(legacy, 'marker.txt'), 'utf8'), 'keep')
        assert.equal(existsSync(join(home, '.tgz-cache')), false)
      }
    } finally { rmSync(home, { recursive: true, force: true }) }
  })
}
