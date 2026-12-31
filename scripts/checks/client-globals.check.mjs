// Subject: the browser bundle is a plain script loaded outside the host's
// module scope. Module-level mutable render state must be declared in that
// script before first use; otherwise React rendering throws a ReferenceError
// (for example `helmdMarkSeq is not defined` in HelmdMark).
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { repoRoot } from './artifacts.mjs'
import { createReporter } from './reporter.mjs'

const source = readFileSync(join(repoRoot, 'packages', 'helmd', 'client.js'), 'utf8')
const report = createReporter('client-globals')

await report.check('helmdMarkSeq is declared as module state before its first use', () => {
  const declaration = /\b(?:let|const|var)\s+helmdMarkSeq\b/.exec(source)
  assert.ok(declaration, 'declare helmdMarkSeq at module scope (let helmdMarkSeq = 0)')
  const firstUse = /\+\+helmdMarkSeq\b/.exec(source)
  assert.ok(firstUse, 'HelmdMark should still allocate unique SVG mask ids')
  assert.ok(declaration.index < firstUse.index, 'the declaration must precede the first ++helmdMarkSeq use')
})

report.finish()
