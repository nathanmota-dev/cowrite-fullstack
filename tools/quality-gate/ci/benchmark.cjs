#!/usr/bin/env node
'use strict'

// Runs a layer's microbenchmarks once and stamps the Vitest JSON report.
const fs = require('node:fs')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const {
  LAYERS,
  REPOSITORY_ROOT,
  assertLayer,
  provenancePath,
  stampArtifact,
} = require('./common.cjs')

function main(layer = process.argv[2]) {
  assertLayer(layer)
  const reportPath = path.join(REPOSITORY_ROOT, 'reports', 'benchmarks', `${layer}.json`)
  fs.rmSync(reportPath, { force: true })
  fs.rmSync(provenancePath(reportPath), { force: true })
  const result = spawnSync(
    'pnpm',
    [
      '--filter',
      LAYERS[layer].package,
      'exec',
      'vitest',
      'bench',
      '--run',
      '--config',
      'vitest.bench.config.ts',
      '--reporter=default',
      '--reporter=json',
      `--outputFile.json=${reportPath}`,
    ],
    { cwd: REPOSITORY_ROOT, stdio: 'inherit' },
  )
  if (result.error) throw result.error
  if (result.status === 0) stampArtifact(reportPath, { layer, kind: 'benchmark' })
  return result.status ?? 1
}

if (require.main === module) process.exitCode = main()
