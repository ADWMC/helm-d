import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { distDir } from './artifacts.mjs'
import { Readable } from 'node:stream'
import fsPromises from 'node:fs/promises'
import { syncBuiltinESMExports } from 'node:module'

function worker(action, dir, index) {
  const code = `import * as c from ${JSON.stringify(pathToFileURL(join(distDir, 'case.js')).href)};
    const dir = ${JSON.stringify(dir)};
    const index = ${index};
    ${action}`
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--input-type=module', '-e', code], { stdio: ['ignore', 'pipe', 'pipe'] })
    let out = '', err = ''
    child.stdout.on('data', chunk => { out += chunk })
    child.stderr.on('data', chunk => { err += chunk })
    child.on('error', reject)
    child.on('close', code => code === 0 ? resolve(JSON.parse(out)) : reject(new Error(err || `worker exit ${code}`)))
  })
}

export async function checkCaseIntegrity(report, c, root) {
  const fixture = goal => c.createCaseDir({ root, goal, samples: [], mode: 'full', route: 'check' })
  const input = title => ({ title, detail: 'bounded observation', evidenceIds: ['E-001'], severity: 'medium', status: 'candidate', repro: 'fixture' })

  if (process.platform === 'win32') await report.check('atomic findings replacement retries transient Windows denial and bounds permanent failure', async () => {
    const dir = (await fixture('rename-retry')).dir
    const original = fsPromises.rename
    let calls = 0
    try {
      fsPromises.rename = async (...args) => {
        if (++calls <= 2) throw Object.assign(new Error('temporary sharing violation'), { code: 'EPERM' })
        return original(...args)
      }
      syncBuiltinESMExports()
      await c.recordFinding(dir, input('retained finding'))
      assert.equal(calls, 3)
      calls = 0
      fsPromises.rename = async () => { calls++; throw Object.assign(new Error('persistent sharing violation'), { code: 'EPERM' }) }
      syncBuiltinESMExports()
      await assert.rejects(() => c.recordFinding(dir, input('failed finding')), /persistent sharing/)
      assert.equal(calls, 10)
      assert.equal((await c.loadFindings(dir)).length, 1)
      assert.equal(existsSync(join(dir, '.findings.lock')), false)
    } finally { fsPromises.rename = original; syncBuiltinESMExports() }
    await c.recordFinding(dir, input('subsequent finding'))
    assert.equal((await c.loadFindings(dir)).length, 2)
  })

  if (process.platform === 'win32') await report.check('findings lock mkdir retries transient Windows delete-pending denial and bounds permanent failure', async () => {
    const dir = (await fixture('mkdir-retry')).dir
    const original = fsPromises.mkdir
    let calls = 0
    try {
      fsPromises.mkdir = async (...args) => {
        if (++calls <= 2) throw Object.assign(new Error('temporary delete-pending denial'), { code: 'EPERM' })
        return original(...args)
      }
      syncBuiltinESMExports()
      await c.recordFinding(dir, input('mkdir-retried finding'))
      assert.equal(calls, 3)
      calls = 0
      fsPromises.mkdir = async () => { calls++; throw Object.assign(new Error('persistent mkdir denial'), { code: 'EPERM' }) }
      syncBuiltinESMExports()
      await assert.rejects(() => c.recordFinding(dir, input('denied finding')), /persistent mkdir denial/)
      assert.equal(calls, 10)
      assert.equal((await c.loadFindings(dir)).length, 1)
      assert.equal(existsSync(join(dir, '.findings.lock')), false)
    } finally { fsPromises.mkdir = original; syncBuiltinESMExports() }
  })

  await report.check('different Chinese titles and targets remain separate while punctuation duplicates merge', async () => {
    const dir = (await fixture('unicode-dedup')).dir
    for (const title of ['登录接口缺少限流', '上传接口缺少类型校验']) await c.recordFinding(dir, input(title))
    assert.equal((await c.loadFindings(dir)).length, 2)
    for (const target of ['登录接口', '上传接口']) await c.recordFinding(dir, { ...input('相同标题'), target })
    assert.equal((await c.loadFindings(dir)).length, 4)
    assert.equal((await c.recordFinding(dir, input('登录接口缺少限流！'))).merged, true)
    assert.equal((await c.loadFindings(dir)).length, 4)
  })

  await report.check('concurrent case creators atomically claim separate directories', async () => {
    const local = await Promise.all(Array.from({ length: 12 }, () => fixture('same goal')))
    assert.equal(new Set(local.map(info => info.dir)).size, 12)
    const remote = await Promise.all(Array.from({ length: 4 }, (_, i) => worker(
      `console.log(JSON.stringify(await c.createCaseDir({root:dir, goal:'same goal', samples:[], mode:'full', route:'check'})))`, root, i)))
    assert.equal(new Set([...local, ...remote].map(info => info.dir)).size, 16)
  })

  await report.check('duplicate sample basenames reject before creating a case and preserve originals', async () => {
    for (const [name, content] of [['a', 'FIRST'], ['b', 'SECOND']]) {
      mkdirSync(join(root, name), { recursive: true }); writeFileSync(join(root, name, 'sample.bin'), content)
    }
    const before = readdirSync(c.casesRoot(root)).sort()
    await assert.rejects(() => c.createCaseDir({ root, goal: 'same sample', samples: ['a', 'b'].map(n => join(root, n, 'sample.bin')), mode: 'full', route: 'check' }), /duplicate sample filename/)
    assert.deepEqual(readdirSync(c.casesRoot(root)).sort(), before)
    assert.equal(readFileSync(join(root, 'a', 'sample.bin'), 'utf8'), 'FIRST')
    assert.equal(readFileSync(join(root, 'b', 'sample.bin'), 'utf8'), 'SECOND')
    const valid = await c.createCaseDir({ root, goal: 'one sample', samples: [join(root, 'a', 'sample.bin')], mode: 'full', route: 'check' })
    assert.equal(readFileSync(join(valid.dir, 'sample', 'sample.bin'), 'utf8'), 'FIRST')
  })

  await report.check('parallel evidence keeps unique ids, full content and a linear metadata chain across processes', async () => {
    const dir = (await fixture('evidence-concurrency')).dir
    const local = await Promise.all(Array.from({ length: 12 }, (_, i) => c.saveEvidence(dir, 'manual_same', `local output ${i}`, 'fixture')))
    assert.equal(new Set(local.map(e => e.id)).size, 12)
    await Promise.all(Array.from({ length: 4 }, (_, i) => worker(
      `const result=await Promise.all(Array.from({length:4},(_,n)=>c.saveEvidence(dir,'manual_same','worker '+index+' '+n,'fixture'))); console.log(JSON.stringify(result))`, dir, i)))
    const last = await c.saveEvidence(dir, 'manual_same', 'parent after children', 'fixture')
    const entries = await c.listEvidence(dir)
    assert.equal(entries.length, 29)
    assert.equal(new Set(entries.map(e => e.id)).size, 29)
    assert.equal(new Set(entries.map(e => readFileSync(join(dir, 'evidence', e.file), 'utf8'))).size, 29)
    assert.equal(last.id, 'E-029')
    const metas = await c.listEvidenceMeta(dir)
    assert.equal(metas.length, 29)
    for (let i = 0; i < metas.length; i++) assert.equal(metas[i].prevHash, i ? metas[i - 1].sha256 : 'genesis')
    assert.deepEqual(await c.staleEvidenceIds(dir), [])
    const repeated = await Promise.all(Array.from({ length: 4 }, () => c.saveEvidence(dir, 'manual_same', 'parent after children', 'fixture')))
    assert.ok(repeated.every(e => e.id === last.id && e.dedup === last.id))
    assert.equal((await c.listEvidence(dir)).length, 29)
  })

  await report.check('failed ledger operations release the lock for later valid calls', async () => {
    const dir = (await fixture('lock-release')).dir
    await assert.rejects(() => c.recordFinding(dir, input('')), /title is required/)
    assert.equal(existsSync(join(dir, '.findings.lock')), false)
    await c.recordFinding(dir, input('valid title'))
    await assert.rejects(() => c.saveEvidence(dir, 'test', null, 'fixture'))
    assert.equal(existsSync(join(dir, '.evidence.lock')), false)
    await c.saveEvidence(dir, 'test', 'valid observation', 'fixture')
  })

  await report.check('parallel findings keep all records and triage updates across processes', async () => {
    const dir = (await fixture('findings-concurrency')).dir
    const local = await Promise.all(Array.from({ length: 12 }, (_, i) => c.recordFinding(dir, input('local finding ' + i))))
    assert.equal(new Set(local.map(r => r.finding.id)).size, 12)
    await Promise.all(Array.from({ length: 4 }, (_, i) => worker(
      `const rows=await Promise.all(Array.from({length:4},(_,n)=>c.recordFinding(dir,{title:'worker '+index+' '+n,detail:'observation',evidenceIds:['E-001'],severity:'medium',status:'candidate'}))); console.log(JSON.stringify(rows))`, dir, i)))
    const rows = await c.loadFindings(dir)
    assert.equal(rows.length, 28)
    assert.equal(new Set(rows.map(f => f.id)).size, 28)
    await Promise.all(rows.map(f => c.updateFinding(dir, f.id, { status: 'rejected' })))
    assert.ok((await c.loadFindings(dir)).every(f => f.status === 'rejected'))
    await Promise.all(Array.from({ length: 4 }, (_, i) => worker(
      `const all=await c.loadFindings(dir);await Promise.all(all.filter((_,n)=>n%4===index).map(f=>c.updateFinding(dir,f.id,{status:'candidate'})));console.log('true')`, dir, i)))
    assert.ok((await c.loadFindings(dir)).every(f => f.status === 'candidate'))
  })

  await report.check('concurrent API triage successes are both retained on disk', async () => {
    const { registerHelmdApi } = await import(pathToFileURL(join(distDir, 'api-routes.js')).href)
    const routes = new Map()
    registerHelmdApi({ webServer: { register(route) { routes.set(route.path, route.handler) } } })
    const info = await fixture('api-triage')
    c.bindCase('integrity-api', info)
    try {
      for (let i = 0; i < 2; i++) await c.recordFinding(info.dir, input('api finding ' + i))
      await Promise.all(['F-001', 'F-002'].map(async id => {
        const req = Readable.from([JSON.stringify({ sessionId: 'integrity-api', id, status: 'rejected' })])
        req.method = 'POST'; req.headers = { 'content-type': 'application/json' }
        let result
        const res = { setHeader() {}, end(text) { result = JSON.parse(text) } }
        await routes.get('/api/helmd/case/findings')(req, res)
        assert.equal(res.statusCode, 200); assert.equal(result.ok, true)
      }))
      assert.equal((await c.loadFindings(info.dir)).filter(f => f.status === 'rejected').length, 2)
    } finally { c.unbindCase('integrity-api') }
  })
}
