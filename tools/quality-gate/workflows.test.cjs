'use strict'

// Static checks for the gate workflows: triggers, path filters and the wiring between
// the CIs, the reusable quality gate, the promotion and the PR report.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { describe, it } = require('node:test')
const { REPOSITORY_ROOT } = require('./ci/common.cjs')
const { selectLayers } = require('./ci/benchmark-layers.cjs')
const { WORKFLOWS: REPORTED } = require('./pr-report.cjs')

const WORKFLOWS = path.join(REPOSITORY_ROOT, '.github', 'workflows')
const read = (name) => fs.readFileSync(path.join(WORKFLOWS, name), 'utf8')
const LAYERS = { backend: 'backend-ci.yml', frontend: 'frontend-ci.yml' }

/** Reads the quoted `paths:` list of a pull_request trigger. */
function pathFilters(name) {
  const lines = read(name).split('\n')
  const start = lines.findIndex((line) => line.trim() === 'paths:')
  assert.notEqual(start, -1, `${name} has no paths filter`)
  const filters = []
  for (const line of lines.slice(start + 1)) {
    if (line.trim().startsWith('#')) continue
    const match = line.match(/^\s+- "([^"]+)"$/)
    if (!match) break
    filters.push(match[1])
  }
  return filters
}

function triggers(name, file) {
  return pathFilters(name).some((pattern) => path.matchesGlob(file, pattern))
}

function workflowName(name) {
  return read(name).match(/^name: (.+)$/m)[1]
}

describe('layer CIs', () => {
  for (const [layer, name] of Object.entries(LAYERS)) {
    it(`${name} produces this run's reports and calls the quality gate`, () => {
      const source = read(name)
      assert.match(source, new RegExp(`node tools/quality-gate/ci/coverage\\.cjs ${layer}\\n`))
      assert.match(source, new RegExp(`node tools/quality-gate/ci/lint\\.cjs ${layer}\\n`))
      assert.match(
        source,
        new RegExp(
          `name: ${layer}-checks-\\$\\{\\{ github\\.run_id \\}\\}-\\$\\{\\{ github\\.run_attempt \\}\\}`,
        ),
      )
      assert.match(source, /uses: \.\/\.github\/workflows\/quality-gate\.yml/)
      assert.match(source, new RegExp(`layer: ${layer}\\n\\s+artifact: ${layer}-checks-`))
    })

    it(`${name} runs when the gate or its baseline changes`, () => {
      assert.ok(triggers(name, 'tools/quality-gate/quality-baseline.json'))
      assert.ok(triggers(name, '.github/workflows/quality-gate.yml'))
      assert.ok(!triggers(name, 'README.md'))
    })
  }

  it('each layer CI runs for its own package and for shared contracts', () => {
    assert.ok(triggers(LAYERS.backend, 'server/api/src/app.ts'))
    assert.ok(!triggers(LAYERS.backend, 'web/src/main.tsx'))
    assert.ok(triggers(LAYERS.frontend, 'web/src/main.tsx'))
    assert.ok(!triggers(LAYERS.frontend, 'server/api/src/app.ts'))
    for (const name of Object.values(LAYERS)) assert.ok(triggers(name, 'contracts/src/index.ts'))
  })
})

describe('quality gate', () => {
  it('is reusable and reads the baseline of the PR base', () => {
    const source = read('quality-gate.yml')
    assert.match(source, /on:\n {2}workflow_call:/)
    assert.match(source, /git show "\$\{BASE_SHA\}:tools\/quality-gate\/quality-baseline\.json"/)
    assert.match(source, /node tools\/quality-gate\/quality-gate\.cjs --layer "\$LAYER"/)
    assert.match(
      source,
      /name: quality-\$\{\{ inputs\.layer \}\}-\$\{\{ github\.run_id \}\}-\$\{\{ github\.run_attempt \}\}/,
    )
  })
})

describe('performance', () => {
  it('runs on every pull request to main and judges with the base gate', () => {
    const source = read('performance.yml')
    assert.match(source, /on:\n {2}pull_request:\n {4}branches: \[main\]/)
    assert.doesNotMatch(source, /^\s+paths:/m)
    assert.match(
      source,
      /cp pr-base\/tools\/quality-gate\/benchmark-gate\.cjs pr-head\/tools\/quality-gate\/benchmark-gate\.cjs/,
    )
    assert.match(source, /--capture "\$BASE_MEASUREMENT"/)
    assert.match(source, /--no-base --projects "\$LAYERS"/)
    assert.match(
      source,
      /name: performance-\$\{\{ github\.run_id \}\}-\$\{\{ github\.run_attempt \}\}/,
    )
  })

  it('measures the layers whose files the pull request changed', () => {
    assert.deepEqual(selectLayers(['.github/workflows/performance.yml']).layers, [
      'backend',
      'frontend',
    ])
  })
})

describe('baseline promotion', () => {
  it('starts Redis for the backend coverage tests', () => {
    const source = read('promote-quality-baseline.yml')
    assert.match(
      source,
      /^ {6}redis:\n {8}image: redis:[^\n]+\n {8}ports: \["6379:6379"\]\n {8}options: --health-cmd "redis-cli ping"/m,
    )
  })

  it('runs after merges to main and never on its own commit', () => {
    const source = read('promote-quality-baseline.yml')
    assert.match(source, /on:\n {2}push:\n {4}branches: \[main\]/)
    assert.match(source, /- tools\/quality-gate\/quality-baseline\.json/)
    assert.match(
      source,
      /contains\(github\.event\.head_commit\.message, '\[baseline-promotion\]'\)/,
    )
    assert.match(source, /node tools\/quality-gate\/promote-baseline\.cjs --push/)
    assert.match(source, /contents: write/)
  })
})

describe('PR report', () => {
  it('listens to every workflow whose report it publishes', () => {
    const source = read('pr-validation.yml')
    for (const workflow of REPORTED) assert.match(source, new RegExp(`- ${workflow.name}\\n`))
    assert.match(source, /require\('\.\/tools\/quality-gate\/publish-pr-report\.cjs'\)/)
  })

  it('names the workflows and artifacts as they really are', () => {
    const names = Object.fromEntries(
      ['backend-ci.yml', 'frontend-ci.yml', 'performance.yml'].map((file) => [
        workflowName(file),
        file,
      ]),
    )
    for (const workflow of REPORTED)
      assert.ok(names[workflow.name], `${workflow.name} is not a workflow`)
    const run = { id: 5, run_attempt: 2 }
    assert.deepEqual(
      REPORTED.map((workflow) => workflow.artifact(run)),
      ['quality-backend-5-2', 'quality-frontend-5-2', 'performance-5-2'],
    )
  })
})
