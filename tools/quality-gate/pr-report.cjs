'use strict'

// One comment per pull request with the state of every gate workflow and their reports.
// publish-pr-report.cjs collects the data; this module only decides states and renders.
const { markdownEscape } = require('./ci/common.cjs')

const MARKER = '<!-- cowrite-pr-report -->'
const MAX_LENGTH = 60_000

// Each workflow, the artifact that holds its report and the report's file name.
const WORKFLOWS = [
  {
    name: 'Backend CI',
    artifact: (run) => `quality-backend-${run.id}-${run.run_attempt}`,
    report: 'quality-gate.md',
  },
  {
    name: 'Frontend CI',
    artifact: (run) => `quality-frontend-${run.id}-${run.run_attempt}`,
    report: 'quality-gate.md',
  },
  {
    name: 'Performance',
    artifact: (run) => `performance-${run.id}-${run.run_attempt}`,
    report: 'performance.md',
  },
]

/** The newest run (and attempt) of a workflow for this exact commit. */
function latestRun(runs, sha) {
  return runs
    .filter((run) => run.head_sha === sha)
    .sort(
      (left, right) => right.run_number - left.run_number || right.run_attempt - left.run_attempt,
    )[0]
}

/**
 * PASS, FAIL, PENDING or SKIPPED. Backend CI and Frontend CI only run when their paths
 * change, so a workflow without a run for this commit was not needed: SKIPPED.
 */
function classify(run) {
  if (!run) return 'SKIPPED'
  if (run.status !== 'completed') return 'PENDING'
  if (run.conclusion === 'success') return 'PASS'
  if (run.conclusion === 'skipped') return 'SKIPPED'
  return 'FAIL'
}

function overall(states) {
  if (states.includes('FAIL')) return 'FAIL'
  if (states.includes('PENDING')) return 'PENDING'
  return 'PASS'
}

/** Report headings one level down, so each sits under the comment's own title. */
function demote(markdown) {
  return markdown.trim().replace(/^(#{1,5}) /gm, '#$1 ')
}

function render({ sha, workflows }) {
  const state = overall(workflows.map((workflow) => workflow.state))
  const lines = [
    MARKER,
    '# Quality and performance report',
    '',
    `**${state}** · commit \`${sha.slice(0, 12)}\``,
    '',
    '| Workflow | Result |',
    '|---|---|',
  ]
  for (const workflow of workflows) {
    const name = workflow.url
      ? `[${markdownEscape(workflow.name)}](${workflow.url})`
      : markdownEscape(workflow.name)
    const note = workflow.state === 'SKIPPED' ? ' (no change in its paths)' : ''
    lines.push(`| ${name} | ${workflow.state}${note} |`)
  }
  for (const workflow of workflows) {
    if (workflow.report) lines.push('', demote(workflow.report))
    else if (workflow.error)
      lines.push(
        '',
        `## ${markdownEscape(workflow.name)}`,
        '',
        `Report unavailable: ${markdownEscape(workflow.error)}`,
      )
  }
  const text = `${lines.join('\n')}\n`
  if (text.length <= MAX_LENGTH) return { state, body: text }
  return {
    state,
    body: `${text.slice(0, MAX_LENGTH - 1_000)}\n\nReport truncated; the full reports are in the workflow artifacts.\n`,
  }
}

module.exports = { MARKER, WORKFLOWS, classify, demote, latestRun, overall, render }
