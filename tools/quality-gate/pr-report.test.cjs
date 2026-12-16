'use strict'

const assert = require('node:assert/strict')
const { describe, it } = require('node:test')
const report = require('./pr-report.cjs')
const { reconcileAndPublish } = require('./publish-pr-report.cjs')

const SHA = 'a'.repeat(40)

function run(overrides = {}) {
  return {
    id: 1,
    run_number: 1,
    run_attempt: 1,
    head_sha: SHA,
    status: 'completed',
    conclusion: 'success',
    ...overrides,
  }
}

describe('PR report states', () => {
  it('picks the newest run and attempt of the commit', () => {
    const runs = [
      run({ id: 1 }),
      run({ id: 2, run_number: 2 }),
      run({ id: 3, run_number: 2, run_attempt: 2 }),
      run({ id: 9, run_number: 9, head_sha: 'b' }),
    ]
    assert.equal(report.latestRun(runs, SHA).id, 3)
  })

  it('classifies runs, and a missing run as skipped', () => {
    assert.equal(report.classify(undefined), 'SKIPPED')
    assert.equal(report.classify(run({ status: 'in_progress', conclusion: null })), 'PENDING')
    assert.equal(report.classify(run()), 'PASS')
    assert.equal(report.classify(run({ conclusion: 'failure' })), 'FAIL')
    assert.equal(report.classify(run({ conclusion: 'cancelled' })), 'FAIL')
  })

  it('fails when any workflow fails and waits while one is running', () => {
    assert.equal(report.overall(['PASS', 'SKIPPED', 'FAIL', 'PENDING']), 'FAIL')
    assert.equal(report.overall(['PASS', 'PENDING']), 'PENDING')
    assert.equal(report.overall(['PASS', 'SKIPPED']), 'PASS')
  })

  it('renders the table and the reports under the comment title', () => {
    const { state, body } = report.render({
      sha: SHA,
      workflows: [
        {
          name: 'Backend CI',
          state: 'PASS',
          url: 'https://example.test/1',
          report: '# Quality Gate (backend)\n\n**PASS**',
        },
        { name: 'Frontend CI', state: 'SKIPPED' },
        { name: 'Performance', state: 'FAIL', error: 'artifact missing' },
      ],
    })
    assert.equal(state, 'FAIL')
    assert.ok(body.startsWith(report.MARKER))
    assert.match(body, /\| \[Backend CI\]\(https:\/\/example.test\/1\) \| PASS \|/)
    assert.match(body, /\| Frontend CI \| SKIPPED \(no change in its paths\) \|/)
    assert.match(body, /^## Quality Gate \(backend\)$/m)
    assert.match(body, /Report unavailable: artifact missing/)
  })
})

function fakeGithub({ comments = [], headSha = SHA, runs = {} } = {}) {
  const calls = []
  const rest = {
    repos: { listPullRequestsAssociatedWithCommit: 'prs' },
    actions: { listRepoWorkflows: 'workflows', listWorkflowRuns: 'runs' },
    issues: {
      listComments: 'comments',
      createComment: async (args) => calls.push(['create', args]),
      updateComment: async (args) => calls.push(['update', args]),
      deleteComment: async (args) => calls.push(['delete', args]),
    },
    pulls: { get: async () => ({ data: { state: 'open', head: { sha: headSha } } }) },
  }
  const github = {
    rest,
    calls,
    paginate: async (method, args) => {
      if (method === 'prs') return [{ number: 7, state: 'open', head: { sha: SHA } }]
      if (method === 'workflows')
        return report.WORKFLOWS.map((workflow, index) => ({ id: index + 1, name: workflow.name }))
      if (method === 'runs') return runs[args.workflow_id] ?? []
      if (method === 'comments') return comments
      throw new Error(`unexpected ${method}`)
    },
  }
  return github
}

const CONTEXT = {
  repo: { owner: 'o', repo: 'r' },
  payload: { workflow_run: { head_sha: SHA, pull_requests: [] } },
}
const CORE = { info: () => {} }

describe('PR report publishing', () => {
  it('creates the comment with the downloaded reports', async () => {
    const github = fakeGithub({
      runs: { 1: [run({ id: 11 })], 3: [run({ id: 33, status: 'in_progress', conclusion: null })] },
    })
    const downloads = []
    const result = await reconcileAndPublish({
      github,
      context: CONTEXT,
      core: CORE,
      download: (_repository, workflowRun, definition) => {
        downloads.push(definition.artifact(workflowRun))
        return '# Quality Gate (backend)\n\n**PASS**'
      },
    })
    assert.equal(result.state, 'PENDING')
    assert.deepEqual(downloads, ['quality-backend-11-1'])
    assert.equal(github.calls[0][0], 'create')
    assert.equal(github.calls[0][1].issue_number, 7)
  })

  it('updates the bot comment and removes duplicates', async () => {
    const comments = [
      { id: 1, user: { type: 'User' }, body: report.MARKER },
      { id: 2, user: { type: 'Bot' }, body: `${report.MARKER} old` },
      { id: 3, user: { type: 'Bot' }, body: `${report.MARKER} older` },
    ]
    const github = fakeGithub({ comments })
    await reconcileAndPublish({ github, context: CONTEXT, core: CORE, download: () => '' })
    assert.deepEqual(
      github.calls.map(([kind, args]) => [kind, args.comment_id]),
      [
        ['update', 2],
        ['delete', 3],
      ],
    )
  })

  it('does not publish a stale report after the head changed', async () => {
    const github = fakeGithub({ headSha: 'b'.repeat(40) })
    assert.equal(
      await reconcileAndPublish({ github, context: CONTEXT, core: CORE, download: () => '' }),
      null,
    )
    assert.deepEqual(github.calls, [])
  })
})
