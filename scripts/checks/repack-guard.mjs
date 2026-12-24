import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { repoRoot } from './artifacts.mjs'
export function checkRepackGuard() {
  const root = mkdtempSync(join(tmpdir(), 'helmd-repack-guard-'))
  try {
    mkdirSync(join(root, 'scripts')); mkdirSync(join(root, 'packages/helmd'), { recursive: true }); mkdirSync(join(root, 'dist-tgz'))
    cpSync(join(repoRoot, 'scripts/repack.ps1'), join(root, 'scripts/repack.ps1'))
    const pkg = join(root, 'packages/helmd/package.json'), preserved = join(root, 'dist-tgz/older.tgz')
    writeFileSync(pkg, '{"version":"1.0.0"}'); writeFileSync(preserved, 'keep historical archive')
    const git = args => execFileSync('git', ['-C', root, ...args], { stdio: 'ignore' })
    git(['init', '-q']); git(['add', 'packages/helmd/package.json'])
    git(['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'fixture'])
    git(['tag', 'v1.0.0'])
    writeFileSync(pkg, '{"version":"1.0.0"}\n')
    const result = spawnSync('pwsh', ['-NoProfile', '-File', join(root, 'scripts/repack.ps1')], { encoding: 'utf8', timeout: 10000, windowsHide: true })
    assert.notEqual(result.status, 0)
    assert.match(result.stderr, /clean checkout/)
    assert.equal(readFileSync(preserved, 'utf8'), 'keep historical archive')
  } finally { rmSync(root, { recursive: true, force: true }) }
}
