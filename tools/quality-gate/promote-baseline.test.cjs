'use strict'

const assert = require('node:assert/strict')
const { describe, it } = require('node:test')
const { decidePromotion, renderSummary } = require('./promote-baseline.cjs')
const gate = require('./quality-gate.cjs')

function coverage(covered, total = 100) {
  return Object.fromEntries(gate.COVERAGE_METRICS.map((metric) => [metric, { covered, total }]))
}
function layer(overrides = {}) {
  return {
    coverage: coverage(80),
    duplication: { duplicatedLines: 10, totalLines: 1000, fragments: 2 },
    violations: { lint: 0, oversizedFiles: 0, oversizedFunctions: 1 },
    oversized: { files: {}, functions: { 'server/api/src/a.ts#FBig': 150 } },
    ...overrides,
  }
}
function baseline(layers = {}, overrides = {}) {
  return {
    schemaVersion: 1,
    generatedFromCommit: 'abc',
    policy: { ...gate.DEFAULT_POLICY, duplication: { ...gate.DEFAULT_POLICY.duplication } },
    layers: { backend: layer(), frontend: layer(), ...layers },
    ...overrides,
  }
}
const PASSED = { status: 'pass', layers: ['backend', 'frontend'] }

describe('baseline promotion', () => {
  it('promotes when a metric improved and the gate passed', () => {
    const decision = decidePromotion({
      baseline: baseline(),
      candidate: baseline({ frontend: layer({ coverage: coverage(85) }) }),
      gateReport: PASSED,
    })
    assert.equal(decision.eligible, true)
    assert.ok(decision.improvements.includes('frontend lines coverage'))
  })

  it('counts less duplication and smaller oversized functions as improvements', () => {
    const decision = decidePromotion({
      baseline: baseline(),
      candidate: baseline({
        backend: layer({
          duplication: { duplicatedLines: 5, totalLines: 1000, fragments: 1 },
          oversized: { files: {}, functions: { 'server/api/src/a.ts#FBig': 120 } },
        }),
        frontend: layer({ oversized: { files: {}, functions: {} } }),
      }),
      gateReport: PASSED,
    })
    assert.deepEqual(decision.improvements, [
      'backend duplication',
      'server/api/src/a.ts#FBig shrank from 150 to 120 lines',
      'server/api/src/a.ts#FBig is no longer over the limit',
    ])
  })

  it('does not promote when nothing improved', () => {
    const decision = decidePromotion({
      baseline: baseline(),
      candidate: baseline(),
      gateReport: PASSED,
    })
    assert.deepEqual(decision, {
      eligible: false,
      reasons: ['No quality metric improved.'],
      improvements: [],
    })
  })

  it('does not promote when the gate failed, ran partially or used another policy', () => {
    const candidate = baseline({ frontend: layer({ coverage: coverage(85) }) })
    assert.equal(
      decidePromotion({ baseline: baseline(), candidate, gateReport: { status: 'fail' } }).eligible,
      false,
    )
    assert.equal(
      decidePromotion({ baseline: baseline(), candidate, gateReport: null }).eligible,
      false,
    )
    assert.equal(
      decidePromotion({
        baseline: baseline(),
        candidate,
        gateReport: { status: 'pass', layers: ['frontend'] },
      }).eligible,
      false,
    )
    const otherPolicy = { ...candidate, policy: { ...candidate.policy, maxFileLines: 500 } }
    assert.match(
      decidePromotion({ baseline: baseline(), candidate: otherPolicy, gateReport: PASSED })
        .reasons[0],
      /another policy/,
    )
  })

  it('summarises the decision', () => {
    const summary = renderSummary(
      { improvements: ['frontend lines coverage'], reasons: [] },
      { status: 'promoted' },
    )
    assert.match(summary, /\*\*PROMOTED\*\*/)
    assert.match(summary, /- frontend lines coverage/)
  })
})
