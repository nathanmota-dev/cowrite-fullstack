#!/usr/bin/env node
'use strict'

// Moves the committed quality baseline forward after a merge to main, so improvements are
// locked in and the next pull request is judged against them. It promotes only when the
// gate passed on the merged commit (nothing got worse) and at least one metric improved.
// Without --push it only reports the decision.
// Usage: node tools/quality-gate/promote-baseline.cjs [--push]
const fs = require('node:fs')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const {
  GateInputError,
  LAYER_NAMES,
  REPOSITORY_ROOT,
  readJson,
  writeJson,
  writeText,
} = require('./ci/common.cjs')
const { COVERAGE_METRICS, validateBaseline } = require('./quality-gate.cjs')

const BASELINE_PATH = path.join(__dirname, 'quality-baseline.json')
const REPORTS_DIRECTORY = path.join(REPOSITORY_ROOT, 'reports')
const CANDIDATE_PATH = path.join(REPORTS_DIRECTORY, 'quality-candidate-baseline.json')
const GATE_REPORT_PATH = path.join(REPORTS_DIRECTORY, 'quality-gate.json')
const SUMMARY_PATH = path.join(REPORTS_DIRECTORY, 'baseline-promotion.md')
const COMMIT_MESSAGE = 'ci: update improved quality baseline'
const COMMIT_MARKER = '[baseline-promotion]'

function ratioIsHigher(current, baseline) {
  if (baseline.total === 0) return false
  if (current.total === 0) return true
  return current.covered * baseline.total > baseline.covered * current.total
}

/** What improved in one layer: higher coverage, less duplication, smaller oversized items. */
function layerImprovements(layer, before, now) {
  const improvements = []
  for (const metric of COVERAGE_METRICS) {
    if (ratioIsHigher(now.coverage[metric], before.coverage[metric])) {
      improvements.push(`${layer} ${metric} coverage`)
    }
  }
  const lower =
    now.duplication.duplicatedLines * before.duplication.totalLines <
    before.duplication.duplicatedLines * now.duplication.totalLines
  if (lower || now.duplication.fragments < before.duplication.fragments) {
    improvements.push(`${layer} duplication`)
  }
  for (const kind of ['files', 'functions']) {
    for (const [key, lines] of Object.entries(before.oversized[kind])) {
      const current = now.oversized[kind][key]
      if (current === undefined) improvements.push(`${key} is no longer over the limit`)
      else if (current < lines) improvements.push(`${key} shrank from ${lines} to ${current} lines`)
    }
  }
  return improvements
}

/** Decides whether the candidate measured on main may replace the committed baseline. */
function decidePromotion({ baseline, candidate, gateReport }) {
  validateBaseline(baseline)
  validateBaseline(candidate)
  if (gateReport?.status !== 'pass') {
    return {
      eligible: false,
      reasons: [
        `The quality gate did not pass on this commit (${gateReport?.status ?? 'no report'}).`,
      ],
      improvements: [],
    }
  }
  if (JSON.stringify(gateReport.layers) !== JSON.stringify(LAYER_NAMES)) {
    return {
      eligible: false,
      reasons: ['The quality gate did not evaluate every layer.'],
      improvements: [],
    }
  }
  if (JSON.stringify(baseline.policy) !== JSON.stringify(candidate.policy)) {
    return {
      eligible: false,
      reasons: ['The candidate was measured with another policy.'],
      improvements: [],
    }
  }
  const improvements = LAYER_NAMES.flatMap((layer) =>
    layerImprovements(layer, baseline.layers[layer], candidate.layers[layer]),
  )
  if (!improvements.length) {
    return { eligible: false, reasons: ['No quality metric improved.'], improvements }
  }
  return { eligible: true, reasons: [], improvements }
}

function git(args) {
  const result = spawnSync('git', args, { cwd: REPOSITORY_ROOT, encoding: 'utf8' })
  if (result.error) throw new GateInputError(`Could not run git: ${result.error.message}`)
  return result
}

function mustGit(args) {
  const result = git(args)
  if (result.status !== 0) {
    throw new GateInputError(
      `git ${args.join(' ')} failed: ${(result.stderr || result.stdout).trim()}`,
    )
  }
  return result.stdout.trim()
}

/** Commits the new baseline on top of the measured commit and pushes it; never forces. */
function commitAndPush(candidate) {
  const sha = mustGit(['rev-parse', 'HEAD'])
  if (mustGit(['status', '--porcelain', '--untracked-files=no'])) {
    throw new GateInputError('Promotion requires a clean checkout of the measured commit.')
  }
  writeJson(BASELINE_PATH, { ...candidate, generatedFromCommit: sha.slice(0, 12) })
  mustGit(['add', path.relative(REPOSITORY_ROOT, BASELINE_PATH)])
  mustGit([
    '-c',
    'user.name=github-actions[bot]',
    '-c',
    'user.email=41898282+github-actions[bot]@users.noreply.github.com',
    'commit',
    '-m',
    COMMIT_MESSAGE,
    '-m',
    COMMIT_MARKER,
  ])
  const push = git(['push', 'origin', 'HEAD:refs/heads/main'])
  if (push.status === 0) return { status: 'promoted' }
  mustGit(['fetch', 'origin', 'main'])
  if (mustGit(['rev-parse', 'origin/main']) !== sha) {
    // A newer merge will measure again and promote from there.
    return { status: 'discarded', reason: 'main advanced before the push; no force push attempted' }
  }
  throw new GateInputError(`Baseline push rejected: ${push.stderr.trim()}`)
}

function renderSummary(decision, result) {
  const lines = [
    '# Quality baseline promotion',
    '',
    `**${result.status.toUpperCase()}**${result.reason ? ` — ${result.reason}` : ''}`,
    '',
  ]
  if (decision.improvements.length)
    lines.push('## Improvements', '', ...decision.improvements.map((item) => `- ${item}`), '')
  if (decision.reasons.length)
    lines.push('## Not promoted', '', ...decision.reasons.map((item) => `- ${item}`), '')
  return `${lines.join('\n')}\n`
}

function runCli(args = process.argv.slice(2)) {
  try {
    const push = args.includes('--push')
    const unknown = args.find((argument) => argument !== '--push')
    if (unknown) throw new GateInputError(`Unknown argument: ${unknown}`)
    const decision = decidePromotion({
      baseline: readJson(BASELINE_PATH, 'committed quality baseline'),
      candidate: readJson(CANDIDATE_PATH, 'candidate quality baseline'),
      gateReport: fs.existsSync(GATE_REPORT_PATH)
        ? readJson(GATE_REPORT_PATH, 'quality gate report')
        : null,
    })
    let result
    if (!decision.eligible) result = { status: 'skipped' }
    else if (!push) result = { status: 'eligible', reason: 'dry run; pass --push to commit' }
    else result = commitAndPush(readJson(CANDIDATE_PATH, 'candidate quality baseline'))
    const summary = renderSummary(decision, result)
    writeText(SUMMARY_PATH, summary)
    process.stdout.write(summary)
    return 0
  } catch (error) {
    process.stderr.write(`${error.name}: ${error.message}\n`)
    return 2
  }
}

module.exports = { COMMIT_MARKER, decidePromotion, layerImprovements, renderSummary }

if (require.main === module) process.exitCode = runCli()
