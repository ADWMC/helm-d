import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { repoRoot } from './artifacts.mjs'

export async function checkUpdaterIntegrity(report) {
  const shells = process.platform === 'win32'
    ? ['pwsh', ...(existsSync('C:/Program Files/Git/bin/bash.exe') ? ['C:/Program Files/Git/bin/bash.exe'] : [])] : ['bash']
  for (const shell of shells) await report.check(`${shell.includes('bash') ? 'Bash' : 'PowerShell'} updater rejects wrong/missing digests and handles quoted home paths`, () => {
    const bash = shell.includes('bash')
    const root = mkdtempSync(join(tmpdir(), 'helmd-updater-'))
    const home = join(root, "operator's home"), profile = join(home, 'profiles/web')
    const legacy = join(profile, 'node_modules/@dsh-security/legacy')
    const installed = join(profile, 'node_modules/@adwmc/helm-d')
    mkdirSync(legacy, { recursive: true }); mkdirSync(installed, { recursive: true })
    const original = JSON.stringify({ dependencies: { '@dsh-security/legacy': '1' } })
    writeFileSync(join(profile, 'package.json'), original)
    writeFileSync(join(legacy, 'keep'), 'keep')
    writeFileSync(join(installed, 'package.json'), '{"version":"0.7.3"}')
    const bytes = Buffer.from('inert test tarball bytes'), asset = join(root, 'asset.tgz'), marker = join(root, 'installed.txt')
    writeFileSync(asset, bytes)
    const digest = 'sha256:' + createHash('sha256').update(bytes).digest('hex')
    const env = { ...process.env, DSH_HOME: home, PROFILE: 'web', GH_TOKEN: '', GITHUB_TOKEN: '', MOCK_ASSET: asset, MOCK_MARKER: marker }
    let args
    if (bash) {
      const bin = join(root, 'bin'); mkdirSync(bin)
      writeFileSync(join(bin, 'curl'), '#!/usr/bin/env bash\nout=""\nwhile [ "$#" -gt 0 ]; do if [ "$1" = "-o" ]; then shift; out="$1"; fi; shift; done\nif [ -n "$out" ]; then cp "$MOCK_ASSET" "$out"; else printf "%s" "$MOCK_RELEASE"; fi\n')
      writeFileSync(join(bin, 'dsh'), '#!/usr/bin/env bash\nprintf "installed" > "$MOCK_MARKER"\n')
      for (const name of ['curl', 'dsh']) chmodSync(join(bin, name), 0o755)
      env.PATH = bin + (process.platform === 'win32' ? ';' : ':') + env.PATH
      env.MOCK_BIN = bin; env.MOCK_SCRIPT = join(repoRoot, 'scripts/update.sh'); env.MOCK_NODE_BIN = dirname(process.execPath)
      args = ['-c', 'if command -v cygpath >/dev/null 2>&1; then MOCK_BIN=$(cygpath -u "$MOCK_BIN"); MOCK_NODE_BIN=$(cygpath -u "$MOCK_NODE_BIN"); fi; export PATH="$MOCK_BIN:$MOCK_NODE_BIN:/usr/bin:/bin:$PATH"; exec bash "$MOCK_SCRIPT" "$@"', 'updater-test']
    } else {
      const runner = join(root, 'runner.ps1')
      writeFileSync(runner, `function Invoke-RestMethod { $env:MOCK_RELEASE | ConvertFrom-Json }
function Invoke-WebRequest { param($Uri, $OutFile, [switch]$UseBasicParsing); Copy-Item -LiteralPath $env:MOCK_ASSET -Destination $OutFile }
function dsh { [IO.File]::WriteAllText($env:MOCK_MARKER, 'installed'); $global:LASTEXITCODE = 0 }
& '${join(repoRoot, 'scripts/update.ps1').replaceAll("'", "''")}' @args
`)
      args = ['-NoProfile', '-File', runner]
    }
    const run = (value, checkOnly = false) => {
      env.MOCK_RELEASE = JSON.stringify({ tag_name: 'v0.7.4', assets: [{ name: 'helmd.tgz', digest: value, browser_download_url: 'https://github.com/ADWMC/helm-d/releases/download/v0.7.4/helmd.tgz' }] })
      return spawnSync(shell, [...args, ...(checkOnly ? [bash ? '--check' : '-CheckOnly'] : [])], { env, encoding: 'utf8', timeout: 30000, windowsHide: true })
    }
    try {
      const check = run(undefined, true)
      assert.equal(check.status, 0, check.stderr || check.stdout)
      assert.equal(existsSync(join(home, '.tgz-cache')), false)
      assert.equal(readFileSync(join(profile, 'package.json'), 'utf8'), original)
      for (const invalid of [undefined, 'sha256:' + '0'.repeat(64)]) {
        const result = run(invalid)
        assert.notEqual(result.status, 0, result.stdout)
        assert.match(result.stderr + result.stdout, /digest|sha256/i)
        assert.equal(existsSync(marker), false, 'never install unverified bytes')
        assert.equal(readFileSync(join(profile, 'package.json'), 'utf8'), original)
        assert.equal(existsSync(join(legacy, 'keep')), true)
      }
      const result = run(digest)
      assert.equal(result.status, 0, result.error?.message || result.stderr || result.stdout)
      assert.match(result.stdout, /installed\s*:\s*(?:@adwmc\/helm-d )?0\.7\.3/)
      assert.equal(readFileSync(marker, 'utf8'), 'installed')
      assert.equal(existsSync(legacy), false)
      assert.doesNotMatch(result.stdout, /\.agent-presets/)
    } finally { rmSync(root, { recursive: true, force: true }) }
  })
}
