// CI validation uses an isolated copy, preserving the developer's plaintext dist.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createDecipheriv, scryptSync } from 'node:crypto'
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { checkRepackGuard } from './checks/repack-guard.mjs'
const repo = resolve(import.meta.dirname, '..')
const root = mkdtempSync(join(tmpdir(), 'helmd-sealed-check-'))
const pkg = join(root, 'packages/helmd')
const unseal = encoded => {
  const [iv, tag, data] = encoded.split('.')
  const key = scryptSync('helm-d/profiles/v1::6f4d2a0c-9e17-4b8e-a3f2-c81d54e7b930', 'helm-d/profiles/v1::salt-v1', 32)
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'))
  decipher.setAuthTag(Buffer.from(tag, 'base64url'))
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64url')), decipher.final()]).toString()
}
const decode = path => JSON.parse(unseal(readFileSync(path, 'utf8')))
const normalize = text => text.replace(/\r\n/g, '\n')
const comparable = files => Object.fromEntries(Object.entries(files).map(([path, text]) => {
  if (path.endsWith('.map')) {
    const map = JSON.parse(text)
    if (map.sourcesContent) map.sourcesContent = map.sourcesContent.map(normalize)
    return [path, JSON.stringify(map)]
  }
  return [path, normalize(text)]
}))
const walk = (dir, prefix = '') => readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? walk(join(dir, entry.name), prefix + entry.name + '/') : [prefix + entry.name])
try {
  checkRepackGuard()
  cpSync(join(repo, 'packages/helmd'), pkg, { recursive: true, filter: path => !['node_modules', '.real'].includes(path.split(/[/\\]/).at(-1)) })
  symlinkSync(join(repo, 'packages/helmd/node_modules'), join(pkg, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir')
  symlinkSync(join(repo, 'node_modules'), join(root, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir')
  cpSync(join(repo, 'scripts/verify-pack.mjs'), join(root, 'scripts/verify-pack.mjs'))
  const run = (script, args = []) => execFileSync(process.execPath, [join(pkg, 'scripts', script), ...args], { stdio: 'inherit', cwd: repo })
  run('build-profiles.mjs')
  const profiles = JSON.parse(readFileSync(join(pkg, 'presets/profiles.dat'), 'utf8'))
  const committedProfiles = JSON.parse(readFileSync(join(repo, 'packages/helmd/presets/profiles.dat'), 'utf8'))
  const plainProfiles = catalog => ({ ...catalog, boost: normalize(unseal(catalog.boost)), profiles: catalog.profiles.map(p => ({ ...p, sealed: normalize(unseal(p.sealed)) })) })
  assert.deepEqual(plainProfiles(committedProfiles), plainProfiles(profiles), 'tracked profiles.dat is stale')
  const sources = new Map(walk(join(pkg, 'presets/profiles')).filter(p => p.endsWith('.md')).map(p => [p.slice(0, -3), readFileSync(join(pkg, 'presets/profiles', p), 'utf8').replace(/\r\n/g, '\n')]))
  assert.deepEqual(profiles.profiles.map(p => p.id).sort(), [...sources.keys()].sort())
  for (const profile of profiles.profiles) {
    const source = sources.get(profile.id)
    const overlay = /^---\nextends: ([^\n]+)\n---\n([\s\S]*)$/.exec(source)
    const expected = overlay ? sources.get(overlay[1]) + '\n\n' + overlay[2] : source
    assert.equal(unseal(profile.sealed), expected, `profile mismatch: ${profile.id}`)
  }
  assert.equal(unseal(profiles.boost), readFileSync(join(pkg, 'presets/boost.txt'), 'utf8'))
  run('build-sealed.mjs')
  const payload = decode(join(pkg, 'payload.dat'))
  assert.deepEqual(comparable(decode(join(repo, 'packages/helmd/payload.dat')).files), comparable(payload.files), 'tracked payload.dat is stale')
  for (const [path, content] of Object.entries(payload.files)) {
    const original = path.startsWith('.real/') ? join(repo, 'packages/helmd/dist', path.slice(6)) : join(repo, 'packages/helmd', path)
    assert.equal(content, readFileSync(original, 'utf8'), `payload/source mismatch: ${path}`)
  }
  const refs = decode(join(pkg, 'references.dat'))
  assert.deepEqual(comparable(decode(join(repo, 'packages/helmd/references.dat')).files), comparable(refs.files), 'tracked references.dat is stale')
  assert.deepEqual(Object.keys(refs.files).sort(), walk(join(repo, 'packages/helmd/references')).sort())
  for (const [path, content] of Object.entries(refs.files)) assert.equal(content, readFileSync(join(repo, 'packages/helmd/references', path), 'utf8'), `reference mismatch: ${path}`)
  assert.ok(Object.keys(payload.files).length > 10)
  assert.ok(Object.keys(refs.files).length > 300)
  execFileSync(process.execPath, [join(root, 'scripts/verify-pack.mjs'), '--require-sealed'], { stdio: 'inherit', cwd: root })
  // Same filenames with different bytes must produce a different content id.
  cpSync(join(repo, 'packages/helmd/dist'), join(pkg, 'dist'), { recursive: true })
  const candidate = join(pkg, 'dist/runtime-paths.js')
  writeFileSync(candidate, readFileSync(candidate, 'utf8') + '\n// content fingerprint fixture\n')
  run('build-sealed.mjs')
  assert.notEqual(decode(join(pkg, 'payload.dat')).hash, payload.hash)
  console.log('sealed-source: PASS (runtime modules, scripts, profiles, boost, references, content fingerprint and 12-file package)')
} finally { rmSync(root, { recursive: true, force: true }) }
