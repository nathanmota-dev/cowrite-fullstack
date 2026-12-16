'use strict'

const assert = require('node:assert/strict')
const { describe, it } = require('node:test')
const { selectLayers } = require('./benchmark-layers.cjs')

describe('benchmark layer selection', () => {
  it('maps each package to its layer', () => {
    assert.deepEqual(selectLayers(['server/api/src/app.ts']).layers, ['backend'])
    assert.deepEqual(selectLayers(['web/src/main.tsx']).layers, ['frontend'])
  })

  it('measures both layers when shared code or tooling changes', () => {
    for (const file of [
      'contracts/src/index.ts',
      'pnpm-lock.yaml',
      'tools/quality-gate/benchmark-gate.cjs',
      '.github/workflows/performance.yml',
    ]) {
      assert.deepEqual(selectLayers([file]).layers, ['backend', 'frontend'], file)
    }
  })

  it('measures nothing for docs and unrelated files', () => {
    assert.deepEqual(selectLayers(['README.md', 'SPEC.md', 'docs/notes.md']).layers, [])
  })
})
