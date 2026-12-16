#!/usr/bin/env node
'use strict'

// Runs Biome on a layer and records a JSON report for the quality gate.
const path = require('node:path')
const {
  GateInputError,
  LAYERS,
  REPOSITORY_ROOT,
  assertLayer,
  runCommand,
  stampArtifact,
  writeJson,
} = require('./common.cjs')

/** Biome's JSON reporter output, reduced to the counts the gate needs. */
function parseBiomeOutput(stdout) {
  let report
  try {
    report = JSON.parse(stdout)
  } catch (error) {
    throw new GateInputError(`Biome did not print a JSON report: ${error.message}`)
  }
  const summary = report?.summary
  if (!summary || !Array.isArray(report.diagnostics)) {
    throw new GateInputError('Biome JSON report has no summary or diagnostics.')
  }
  const files = (summary.changed ?? 0) + (summary.unchanged ?? 0)
  const diagnostics = report.diagnostics.map(({ severity, category, message, location }) => ({
    severity,
    category,
    message,
    filePath: location?.path,
    line: location?.start?.line,
  }))
  return {
    files,
    errors: summary.errors ?? 0,
    warnings: summary.warnings ?? 0,
    diagnosticsNotPrinted: summary.diagnosticsNotPrinted ?? 0,
    diagnostics,
  }
}

function main(layer = process.argv[2]) {
  assertLayer(layer)
  const biome = path.join(REPOSITORY_ROOT, 'node_modules', '.bin', 'biome')
  const result = runCommand(biome, ['check', ...LAYERS[layer].lintTargets, '--reporter=json'])
  const report = { layer, ...parseBiomeOutput(result.stdout) }
  const reportPath = path.join(REPOSITORY_ROOT, 'reports', layer, 'lint.json')
  writeJson(reportPath, report)
  stampArtifact(reportPath, { layer, kind: 'lint' })
  for (const item of report.diagnostics) {
    process.stdout.write(`${item.filePath}:${item.line} ${item.category} ${item.message}\n`)
  }
  const problems = report.errors + report.warnings
  process.stdout.write(`Biome ${layer}: ${report.files} files, ${problems} problem(s).\n`)
  return problems === 0 ? 0 : 1
}

module.exports = { parseBiomeOutput }

if (require.main === module) {
  try {
    process.exitCode = main()
  } catch (error) {
    process.stderr.write(`${error.stack ?? error}\n`)
    process.exitCode = 2
  }
}
