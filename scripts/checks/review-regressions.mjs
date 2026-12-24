import assert from 'node:assert/strict'
import fs from 'node:fs'
import { join } from 'node:path'
import { createServer } from 'node:http'
import { syncBuiltinESMExports } from 'node:module'
import { pathToFileURL } from 'node:url'
import { crc32 } from 'node:zlib'
import { distDir, repoRoot } from './artifacts.mjs'

// Minimal inert tar fixtures: never execute archive contents.
function tar(entries) {
  const chunks = []
  for (const { name, type = '0', target = '', text = '' } of entries) {
    const header = Buffer.alloc(512), body = Buffer.from(text)
    header.write(name, 0, 100); header.write('0000755\0', 100); header.write('0000000\0', 108); header.write('0000000\0', 116)
    header.write(body.length.toString(8).padStart(11, '0') + '\0', 124); header.write('00000000000\0', 136)
    header.fill(32, 148, 156); header.write(type, 156); header.write(target, 157, 100); header.write('ustar\0', 257)
    header.write([...header].reduce((n, b) => n + b, 0).toString(8).padStart(6, '0') + '\0 ', 148)
    chunks.push(header, body, Buffer.alloc((512 - body.length % 512) % 512))
  }
  return Buffer.concat([...chunks, Buffer.alloc(1024)])
}

function zip(entries) {
  const local = [], central = []
  let offset = 0, size = 0
  for (const { name, text = '', mode = 0o100644 } of entries) {
    const filename = Buffer.from(name), body = Buffer.from(text), crc = crc32(body)
    const head = Buffer.alloc(30)
    head.writeUInt32LE(0x04034b50); head.writeUInt16LE(20, 4); head.writeUInt32LE(crc, 14)
    head.writeUInt32LE(body.length, 18); head.writeUInt32LE(body.length, 22); head.writeUInt16LE(filename.length, 26)
    local.push(head, filename, body)
    const index = Buffer.alloc(46)
    index.writeUInt32LE(0x02014b50); index.writeUInt16LE(0x0314, 4); index.writeUInt16LE(20, 6)
    index.writeUInt32LE(crc, 16); index.writeUInt32LE(body.length, 20); index.writeUInt32LE(body.length, 24)
    index.writeUInt16LE(filename.length, 28); index.writeUInt32LE((mode * 65536) >>> 0, 38); index.writeUInt32LE(offset, 42)
    central.push(index, filename); size += index.length + filename.length; offset += head.length + filename.length + body.length
  }
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(size, 12); end.writeUInt32LE(offset, 16)
  return Buffer.concat([...local, ...central, end])
}

export async function checkArchiveSafety(report, installer, home) {
  await report.check('ZIP extraction preserves files and rejects Unix symlink entries before writing', () => {
    for (const malicious of [false, true]) {
      const archive = join(home, `zip-${malicious}.zip`), out = join(home, `zip-${malicious}`)
      fs.mkdirSync(out)
      fs.writeFileSync(archive, zip(malicious
        ? [{ name: 'link', mode: 0o120777, text: '..' }, { name: 'link/escaped.txt', text: 'must not write' }]
        : [{ name: 'bin/tool', text: 'inert ZIP file' }]))
      if (malicious) {
        assert.throws(() => installer.extract(archive, out), /archive|unsafe/)
        assert.deepEqual(fs.readdirSync(out), [])
      } else { installer.extract(archive, out); assert.equal(fs.readFileSync(join(out, 'bin/tool'), 'utf8'), 'inert ZIP file') }
    }
  })
  await report.check('archive extraction preserves normal files and rejects links/traversal before writing', () => {
    const valid = join(home, 'valid.tar'), dest = join(home, 'valid')
    fs.mkdirSync(dest); fs.writeFileSync(valid, tar([{ name: 'bin/', type: '5' }, { name: 'bin/tool', text: 'inert test file' }]))
    installer.extract(valid, dest)
    assert.equal(fs.readFileSync(join(dest, 'bin/tool'), 'utf8'), 'inert test file')
    for (const [label, entries] of Object.entries({
      symlink: [{ name: 'link', type: '2', target: '..' }, { name: 'link/escaped.txt', text: 'must not write' }],
      hardlink: [{ name: 'link', type: '1', target: '../outside.txt' }],
      traversal: [{ name: '../escaped.txt', text: 'must not write' }],
      absolute: [{ name: 'C:/escaped.txt', text: 'must not write' }],
      duplicate: [{ name: 'same', text: 'a' }, { name: 'SAME', text: 'b' }],
    })) {
      const archive = join(home, label + '.tar'), out = join(home, label)
      fs.writeFileSync(archive, tar(entries)); fs.mkdirSync(out)
      assert.throws(() => installer.extract(archive, out), /archive|unsafe|duplicate/)
      assert.equal(fs.existsSync(join(home, 'escaped.txt')), false)
      assert.deepEqual(fs.readdirSync(out), [], `${label}: preflight must precede writes`)
    }
  })
  await report.check('oversized local mirror is rejected before reading bytes', async () => {
    const file = join(home, 'huge.tar'), fd = fs.openSync(file, 'w')
    fs.ftruncateSync(fd, 512 * 1024 * 1024 + 1); fs.closeSync(fd)
    await assert.rejects(installer.installCatalogMirror('ffuf', file, 'a'.repeat(64)), /larger than/)
    fs.unlinkSync(file)
  })
  await report.check('binary transport enforces byte limits on declared, chunked and redirected bodies', async () => {
    const { requestBuffer } = await import(pathToFileURL(join(distDir, 'star-gate.js')))
    const server = createServer((req, res) => {
      if (req.url === '/redirect') { res.writeHead(302, { location: '/chunked' }); res.end(); return }
      if (req.url === '/length') res.setHeader('content-length', 2048)
      if (req.url === '/small') { res.end('okay'); return }
      res.write(Buffer.alloc(1024)); res.end(Buffer.alloc(1024))
    })
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
    const base = `http://127.0.0.1:${server.address().port}`
    try {
      for (const path of ['/length', '/chunked', '/redirect']) await assert.rejects(requestBuffer(base + path, { method: 'GET', headers: {}, maxBytes: 64 }), /exceeds|aborted/)
      assert.equal((await requestBuffer(base + '/small', { method: 'GET', headers: {}, maxBytes: 64 })).buffer.toString(), 'okay')
    } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)) }
  })
}

export async function checkReferenceRepairs(report, tools, advisory, home) {
  await report.check('catalog rejects inherited object keys and preserves string output', async () => {
    for (const domain of ['constructor', 'toString', '__proto__']) assert.match(await tools.get('skill_catalog').execute({ domain }), /^unknown domain:/)
  })
  await report.check('unwritable receipt storage preserves tool content and exposes a warning', async () => {
    const saved = process.env.HELMD_TOOLS_DIR
    const file = join(home, 'not-a-directory'); fs.writeFileSync(file, '')
    process.env.HELMD_TOOLS_DIR = file
    try {
      const exec = { agent: { id: 'receipt-failure', session: { snapshotEvents: () => [] } } }
      assert.match(await tools.get('route_task').execute({ hint: 'APK' }, exec), /WARNING:.*persistence failed/)
      const content = await tools.get('read_reference').execute({ path: 'toolbox/decision-tree.md' }, exec)
      assert.match(content, /WARNING:.*persistence failed/)
      assert.ok(content.length > 200)
      assert.equal(advisory.hasLoadedPath(exec.agent.id, 'toolbox/decision-tree.md'), true)
    } finally { process.env.HELMD_TOOLS_DIR = saved }
  })
  await report.check('sealed references resolve extensions, unique flat names and directories', async () => {
    const sealed = await import(pathToFileURL(join(distDir, 'sealed-refs.js')))
    const expected = sealed.readSealedReference('toolbox/decision-tree.md')
    assert.ok(expected)
    assert.equal(sealed.readSealedReference('toolbox/decision-tree'), expected)
    assert.equal(sealed.readSealedReference('decision-tree'), expected)
    assert.equal(sealed.readSealedReference('toolbox'), sealed.readSealedReference('toolbox/index.md'))
    assert.equal(sealed.readSealedByAbsPath(join(repoRoot, 'packages/helmd/references/toolbox/decision-tree')), expected)
    assert.equal(sealed.readSealedReference('../toolbox/decision-tree'), undefined)
  })
  await report.check('prompt stripping preserves code indentation and missing fs service falls back', async () => {
    const { stripHarnessPersona } = await import(pathToFileURL(join(distDir, 'prompt-assembly.js')))
    const text = 'Example:\n```js\n  const data = 1;\n    return data;\n```\n| col   | value |'
    assert.equal(stripHarnessPersona(text), text)
    const { readTextSeam } = await import(pathToFileURL(join(distDir, 'seam.js')))
    const file = join(home, 'fallback.txt'); fs.writeFileSync(file, 'local fallback')
    assert.equal(await readTextSeam({ get() { throw new Error('undeclared fs') } }, file), 'local fallback')
  })
}

export async function checkBoundedAsar(report, reader, archive, entry) {
  await report.check('raw ASAR probes read only the frame, JSON header and selected entry', () => {
    const originalFile = fs.readFileSync, originalRead = fs.readSync
    let bytes = 0
    fs.readFileSync = function (path, ...args) { if (String(path) === archive) throw new Error('whole archive read forbidden'); return originalFile.call(this, path, ...args) }
    fs.readSync = function (...args) { const count = originalRead.apply(this, args); bytes += count; return count }
    syncBuiltinESMExports()
    try { assert.ok(reader(archive, entry)); assert.ok(bytes > 16 && bytes < 64 * 1024, `read ${bytes} bytes`) }
    finally { fs.readFileSync = originalFile; fs.readSync = originalRead; syncBuiltinESMExports() }
  })
}
