'use strict'

// Called by pr-validation.yml (actions/github-script) each time a gate workflow starts or
// finishes: reads the latest run of every workflow for the pull request's head commit,
// downloads the reports of the finished ones and creates or updates the single comment.
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { MARKER, WORKFLOWS, classify, latestRun, render } = require('./pr-report.cjs')

const MAX_REPORT_BYTES = 5 * 1024 * 1024

function findFile(directory, name) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) continue
    const file = path.join(directory, entry.name)
    if (entry.isFile() && entry.name === name) return file
    if (entry.isDirectory()) {
      const match = findFile(file, name)
      if (match) return match
    }
  }
  return null
}

/** Downloads one artifact with the GitHub CLI and returns the report it holds. */
function downloadReport(repository, run, definition) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'cowrite-pr-report-'))
  try {
    const result = spawnSync(
      'gh',
      [
        'run',
        'download',
        String(run.id),
        '--repo',
        repository,
        '--name',
        definition.artifact(run),
        '--dir',
        directory,
      ],
      { encoding: 'utf8' },
    )
    if (result.status !== 0) throw new Error(`artifact ${definition.artifact(run)} is unavailable`)
    const file = findFile(directory, definition.report)
    if (!file) throw new Error(`${definition.report} is missing from the artifact`)
    if (fs.statSync(file).size > MAX_REPORT_BYTES)
      throw new Error(`${definition.report} is too large`)
    return fs.readFileSync(file, 'utf8')
  } finally {
    fs.rmSync(directory, { recursive: true, force: true })
  }
}

async function findPullRequest(github, repo, event) {
  const sha = event.head_sha
  const associated = await github.paginate(github.rest.repos.listPullRequestsAssociatedWithCommit, {
    ...repo,
    commit_sha: sha,
    per_page: 100,
  })
  return [...associated, ...(event.pull_requests ?? [])].find(
    (pr) => (pr.state === undefined || pr.state === 'open') && pr.head?.sha === sha,
  )
}

async function collectWorkflows({ github, repo, sha, download }) {
  const catalog = await github.paginate(github.rest.actions.listRepoWorkflows, {
    ...repo,
    per_page: 100,
  })
  const workflows = []
  for (const definition of WORKFLOWS) {
    const found = catalog.find((workflow) => workflow.name === definition.name)
    const runs = found
      ? await github.paginate(github.rest.actions.listWorkflowRuns, {
          ...repo,
          workflow_id: found.id,
          event: 'pull_request',
          head_sha: sha,
          per_page: 100,
        })
      : []
    const run = latestRun(runs, sha)
    const workflow = { name: definition.name, state: classify(run), url: run?.html_url }
    if (run?.status === 'completed' && workflow.state !== 'SKIPPED') {
      try {
        workflow.report = download(`${repo.owner}/${repo.repo}`, run, definition)
      } catch (error) {
        workflow.error = error.message
      }
    }
    workflows.push(workflow)
  }
  return workflows
}

async function reconcileAndPublish({ github, context, core, download = downloadReport }) {
  const repo = context.repo
  const event = context.payload.workflow_run
  const pr = await findPullRequest(github, repo, event)
  if (!pr) {
    core.info('No open pull request has this commit as its head; nothing to report.')
    return null
  }
  const workflows = await collectWorkflows({ github, repo, sha: event.head_sha, download })
  const { state, body } = render({ sha: event.head_sha, workflows })
  // A newer commit may have arrived meanwhile: its own events will publish its report.
  const current = await github.rest.pulls.get({ ...repo, pull_number: pr.number })
  if (current.data.state !== 'open' || current.data.head.sha !== event.head_sha) {
    core.info('The pull request head changed; this report is stale.')
    return null
  }
  const comments = await github.paginate(github.rest.issues.listComments, {
    ...repo,
    issue_number: pr.number,
    per_page: 100,
  })
  const existing = comments.filter(
    (comment) => comment.user?.type === 'Bot' && comment.body?.includes(MARKER),
  )
  if (existing.length) {
    await github.rest.issues.updateComment({ ...repo, comment_id: existing[0].id, body })
  } else {
    await github.rest.issues.createComment({ ...repo, issue_number: pr.number, body })
  }
  for (const duplicate of existing.slice(1)) {
    await github.rest.issues.deleteComment({ ...repo, comment_id: duplicate.id })
  }
  return { state, body, number: pr.number }
}

module.exports = { collectWorkflows, findFile, reconcileAndPublish }
