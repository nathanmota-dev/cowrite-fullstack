'use strict'

const assert = require('node:assert/strict')
const { describe, it } = require('node:test')
const { parseBiomeOutput } = require('./lint.cjs')

describe('Biome JSON report', () => {
  it('counts checked files, errors and warnings', () => {
    const output = JSON.stringify({
      summary: { changed: 0, unchanged: 3, errors: 1, warnings: 2, diagnosticsNotPrinted: 0 },
      diagnostics: [
        {
          severity: 'error',
          category: 'lint/style/useNamingConvention',
          message: 'bad name',
          location: { path: 'web/src/a.ts', start: { line: 1, column: 5 } },
        },
      ],
    })
    const report = parseBiomeOutput(output)
    assert.equal(report.files, 3)
    assert.equal(report.errors, 1)
    assert.equal(report.warnings, 2)
    assert.deepEqual(report.diagnostics[0], {
      severity: 'error',
      category: 'lint/style/useNamingConvention',
      message: 'bad name',
      filePath: 'web/src/a.ts',
      line: 1,
    })
  })

  it('rejects output that is not a Biome JSON report', () => {
    assert.throws(() => parseBiomeOutput('Checked 3 files'), /did not print a JSON report/)
    assert.throws(() => parseBiomeOutput('{}'), /no summary or diagnostics/)
  })
})
