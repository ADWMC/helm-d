// Subject: the finding register — severity/status/confidence, CVSS authority,
// evidence-strength rules and dedup. Design surveyed from ARTEX (severity +
// triage states), xalgorix (CVSS→severity, weak-evidence downgrade), Decepticon
// (critical/high need 2+ verification methods), VulnClaw (dedup by type+location).
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { distDir } from './artifacts.mjs'
import { createReporter, skip } from './reporter.mjs'
import { checkCaseIntegrity } from './case-integrity.mjs'

const entry = join(distDir, 'case.js')
if (!existsSync(entry)) skip('finding-registry', 'need packages/helmd/dist (run pnpm build)')
const home = mkdtempSync(join(tmpdir(), 'helmd-findings-'))
process.env.DSH_HOME = home
const caseApi = await import(pathToFileURL(entry).href)
const report = createReporter('finding-registry')

function freshCase(name) {
  const dir = join(home, 'helmd-cases', name)
  mkdirSync(join(dir, 'evidence'), { recursive: true })
  writeFileSync(join(dir, 'CASE.md'), 'status: open\ngoal: findings\nmode: full\nroute: reverse\n')
  return dir
}

await report.check('critical with a single evidence id is downgraded one band', async () => {
  const dir = freshCase('downgrade')
  const recorded = await caseApi.recordFinding(dir, {
    title: 'single evidence critical', detail: 'd', evidenceIds: ['E-001'], severity: 'critical', repro: 'cmd',
  })
  assert.equal(recorded.finding.severity, 'high')
  assert.ok(recorded.notes.some((note) => note.includes('downgraded')))
})

await report.check('critical with two independent evidence ids is accepted', async () => {
  const dir = freshCase('critical')
  const recorded = await caseApi.recordFinding(dir, {
    title: 'two evidence critical', detail: 'd', evidenceIds: ['E-001', 'E-002'], severity: 'critical', repro: 'cmd',
  })
  assert.equal(recorded.finding.severity, 'critical')
  assert.equal(recorded.finding.status, 'candidate')
})

await report.check('CVSS overrides the asserted severity and keeps it for audit', async () => {
  const dir = freshCase('cvss')
  const recorded = await caseApi.recordFinding(dir, {
    title: 'cvss says critical', detail: 'd', evidenceIds: ['E-001', 'E-002'], severity: 'low', cvss: 9.8, repro: 'cmd',
  })
  assert.equal(recorded.finding.severity, 'critical')
  assert.equal(recorded.finding.assertedSeverity, 'low')
})

await report.check('unverified confidence caps severity at medium', async () => {
  const dir = freshCase('confidence')
  const recorded = await caseApi.recordFinding(dir, {
    title: 'unverified claim', detail: 'd', evidenceIds: ['E-001', 'E-002'], severity: 'critical', confidence: 'unverified', repro: 'cmd',
  })
  assert.equal(recorded.finding.severity, 'medium')
})

await report.check('same vuln_class + target + title merges instead of duplicating', async () => {
  const dir = freshCase('dedup')
  const first = await caseApi.recordFinding(dir, {
    title: 'License check is base64', detail: 'd', evidenceIds: ['E-001'], severity: 'medium',
    vulnClass: 'license-bypass', target: 'license_check.py', repro: 'cmd',
  })
  const second = await caseApi.recordFinding(dir, {
    title: 'license check is BASE64!', detail: 'd2', evidenceIds: ['E-002', 'E-003'], severity: 'high',
    vulnClass: 'license-bypass', target: 'license_check.py', repro: 'cmd',
  })
  assert.equal(second.merged, true)
  assert.equal(second.finding.id, first.finding.id)
  assert.equal(second.finding.seenCount, 2)
  assert.equal(second.finding.severity, 'high', 'merge keeps the higher severity')
  assert.deepEqual(second.finding.evidenceIds.sort(), ['E-001', 'E-002', 'E-003'])
  const findings = await caseApi.loadFindings(dir)
  assert.equal(findings.length, 1, 'registry must not grow on duplicates')
})

await report.check('update_finding moves the triage state and rejects unknown enums', async () => {
  const dir = freshCase('lifecycle')
  const recorded = await caseApi.recordFinding(dir, {
    title: 'lifecycle', detail: 'd', evidenceIds: ['E-001'], severity: 'medium', repro: 'cmd',
  })
  const updated = await caseApi.updateFinding(dir, recorded.finding.id, { status: 'rejected', note: 'could not reproduce' })
  assert.equal(updated.status, 'rejected')
  await assert.rejects(() => caseApi.updateFinding(dir, recorded.finding.id, { status: 'bogus' }), /unknown finding status/)
  const counts = caseApi.findingStatusCounts(await caseApi.loadFindings(dir))
  assert.equal(counts.rejected, 1)
})

await report.check('legacy findings.md is still readable with safe defaults', async () => {
  const dir = freshCase('legacy')
  writeFileSync(join(dir, 'findings.md'), '# FINDINGS legacy\n\n## old finding\ndetail text\nevidence: E-001, E-002\nrepro: cmd\n')
  const findings = await caseApi.loadFindings(dir)
  assert.equal(findings.length, 1)
  assert.equal(findings[0].severity, 'info')
  assert.equal(findings[0].status, 'verified')
  assert.deepEqual(findings[0].evidenceIds, ['E-001', 'E-002'])
  const severity = caseApi.severityCounts(findings)
  assert.equal(severity.info, 1)
})

await report.check('quotes are bound to real evidence and remain separate from triage', async () => {
  const dir = freshCase('quote-assessment')
  const proof = await caseApi.saveEvidence(dir, 'recon_http', 'HTTP/1.1 200 OK\nuser=admin; role=owner', 'response')
  const negative = await caseApi.saveEvidence(dir, 'recon_http', 'HTTP/1.1 403 Forbidden\nrole=guest', 'control')
  const quote = 'user=admin; role=owner'
  await assert.rejects(() => caseApi.recordFinding(dir, {
    title: 'bad quote', detail: 'd', evidenceIds: [proof.id], severity: 'medium',
    proofQuotes: [{ evidenceId: proof.id, quote: 'user=admin; role=another' }],
  }), /quote not found/)
  const { finding } = await caseApi.recordFinding(dir, {
    title: 'privilege response', detail: 'd', evidenceIds: [proof.id], severity: 'medium', status: 'candidate',
    negativeEvidenceIds: [negative.id], negativeControl: 'Guest response is 403',
    confidenceRationale: 'Admin response is observed; authorization scope is unknown',
    proofQuotes: [{ evidenceId: proof.id, quote }], repro: 'request admin and guest',
  })
  let [row] = await caseApi.assessFindings(dir)
  assert.equal(row.status, 'candidate', 'a matched quote cannot promote vulnerability status')
  assert.equal(row.assessment.evidenceCheck, 'matched')
  assert.equal(row.assessment.quotes[0].matched, true)
  assert.equal(row.confidenceRationale, 'Admin response is observed; authorization scope is unknown')
  assert.deepEqual(row.negativeEvidenceIds, [negative.id])
  const legacy = await caseApi.recordFinding(dir, {
    title: 'old observation', detail: 'd', evidenceIds: [proof.id], severity: 'low', repro: 'cmd',
  })
  assert.equal((await caseApi.assessFindings(dir)).find((item) => item.id === legacy.finding.id).assessment.evidenceCheck, 'not_assessed')
  writeFileSync(proof.path, 'HTTP/1.1 200 OK\nuser=guest; role=reader')
  ;[row] = await caseApi.assessFindings(dir)
  assert.equal(row.assessment.evidenceCheck, 'stale', 'tampering must invalidate a matching verdict')
  assert.equal(row.assessment.quotes[0].matched, false)
  assert.equal(row.status, 'candidate')
})

await checkCaseIntegrity(report, caseApi, home)
await report.check('merge never promotes without explicit status, and update retains evidence/confidence/CVSS limits', async () => {
  const dir = freshCase('update-integrity')
  const input = { title: 'candidate default', detail: 'observed', evidenceIds: ['E-001'], severity: 'low', confidence: 'unverified' }
  const first = await caseApi.recordFinding(dir, input)
  assert.equal(first.finding.status, 'candidate')
  const second = await caseApi.recordFinding(dir, { ...input, severity: 'critical', evidenceIds: ['E-002', 'E-003'], confidence: 'confirmed' })
  assert.equal(second.finding.status, 'candidate')
  assert.equal(second.finding.severity, 'medium', 'merging must not discard existing unverified confidence')
  const updated = await caseApi.updateFinding(dir, first.finding.id, { severity: 'critical', status: 'verified' })
  assert.equal(updated.severity, 'medium')
  const single = await caseApi.recordFinding(dir, { title: 'one evidence', detail: 'd', evidenceIds: ['E-001'], severity: 'low' })
  assert.equal((await caseApi.updateFinding(dir, single.finding.id, { severity: 'critical' })).severity, 'high')
  const cvss = await caseApi.recordFinding(dir, { title: 'scored', detail: 'd', evidenceIds: ['E-001', 'E-002'], severity: 'low', cvss: 4.2 })
  assert.equal((await caseApi.updateFinding(dir, cvss.finding.id, { severity: 'critical' })).severity, 'medium')
  const merged = await caseApi.recordFinding(dir, { title: 'scored', detail: 'same', evidenceIds: ['E-001', 'E-002'], severity: 'critical' })
  assert.equal(merged.finding.severity, 'medium', 'merge must retain the authoritative CVSS score')
  await caseApi.recordFinding(dir, { title: 'scored', detail: 'same', evidenceIds: ['E-001', 'E-002'], severity: 'critical', cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H' })
  const rescored = await caseApi.recordFinding(dir, { title: 'scored', detail: 'same', evidenceIds: ['E-001', 'E-002'], severity: 'critical', cvss: 2.1 })
  assert.equal(rescored.finding.cvssVector, undefined, 'a new scalar score supersedes the old vector')
  assert.equal(rescored.finding.severity, 'low')
  assert.equal((await caseApi.updateFinding(dir, cvss.finding.id, { severity: 'critical' })).severity, 'low')
})
rmSync(home, { recursive: true, force: true })
report.finish()
