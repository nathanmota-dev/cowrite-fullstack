#!/usr/bin/env node
'use strict'

// Local `pnpm perf:check`: measures the base (main by default) and the current tree back
// to back on this machine and compares them, like the Performance workflow does on CI.
// The base is exported with `git archive` into a temporary folder under node_modules/.cache
// (no worktree, no branch switch), installed and measured with its own scripts.
// Usage: node tools/quality-gate/performance-compare.cjs [--base <ref>]
const fs = require('node:fs')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { GateInputError, LAYER_NAMES, REPOSITORY_ROOT } = require('./ci/common.cjs')

const GATE = 'tools/quality-gate/benchmark-gate.cjs'
const RUNNER = 'tools/quality-gate/ci/benchmark.cjs'

function run(command, args, cwd, options = {}) {
  const result = spawnSync(command, args, { cwd, stdio: 'inherit', ...options })
  if (result.error) throw new GateInputError(`Could not run ${command}: ${result.error.message}`)
  return result.status ?? 1
}

function git(args) {
  const result = spawnSync('git', args, { cwd: REPOSITORY_ROOT, encoding: 'utf8' })
  if (result.status !== 0) {
    throw new GateInputError(
      `git ${args.join(' ')} failed: ${(result.stderr || result.stdout).trim()}`,
    )
  }
  return result.stdout.trim()
}

function parseArguments(args) {
  let base = 'main'
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === '--') continue
    if (args[index] === '--base' && args[index + 1]) base = args[++index]
    else throw new GateInputError(`Unknown argument: ${args[index]}`)
  }
  return { base }
}

/** Exports the base commit into a temporary folder and installs it. */
function prepareBase(commit, directory) {
  const archive = spawnSync('git', ['archive', '--format=tar', commit], {
    cwd: REPOSITORY_ROOT,
    maxBuffer: 1024 * 1024 * 1024,
  })
  if (archive.status !== 0) throw new GateInputError(`git archive ${commit} failed.`)
  const extract = spawnSync('tar', ['-x', '-C', directory], { input: archive.stdout })
  if (extract.status !== 0) throw new GateInputError('Could not extract the base tree.')
  // No lifecycle scripts: the root `prepare` needs a git checkout, and the benchmarks need none.
  const install = ['install', '--frozen-lockfile', '--prefer-offline', '--ignore-scripts']
  if (run('pnpm', install, directory) !== 0) {
    throw new GateInputError('Could not install the base dependencies.')
  }
}

function measure(root, layers) {
  for (const layer of layers) {
    if (run('node', [path.join(root, RUNNER), layer], root) !== 0) {
      throw new GateInputError(`The ${layer} benchmarks failed in ${root}.`)
    }
  }
}

function main(args = process.argv.slice(2)) {
  const { base } = parseArguments(args)
  const commit = git(['rev-parse', base])
  // On the same disk as the repository, so pnpm links packages from its store instead of
  // downloading them again.
  const cache = path.join(REPOSITORY_ROOT, 'node_modules', '.cache')
  fs.mkdirSync(cache, { recursive: true })
  const temporary = fs.mkdtempSync(path.join(cache, 'cowrite-perf-'))
  const measurement = path.join(temporary, 'base-benchmarks.json')
  const baseTree = path.join(temporary, 'base')
  fs.mkdirSync(baseTree)
  const layers = LAYER_NAMES.join(',')
  try {
    prepareBase(commit, baseTree)
    const label = `${base}@${commit.slice(0, 12)} (measured on this machine)`
    if (fs.existsSync(path.join(baseTree, GATE))) {
      measure(baseTree, LAYER_NAMES)
      if (run('node', [GATE, '--capture', measurement, '--projects', layers], baseTree) !== 0) {
        throw new GateInputError('Could not capture the base measurement.')
      }
    } else {
      process.stdout.write(`${base} has no benchmarks yet; measuring only the current tree.\n`)
    }
    measure(REPOSITORY_ROOT, LAYER_NAMES)
    const compareArgs = fs.existsSync(measurement)
      ? ['--baseline', measurement, '--projects', layers]
      : ['--no-base', '--projects', layers]
    return run('node', [GATE, ...compareArgs], REPOSITORY_ROOT, {
      env: { ...process.env, BENCHMARK_BASELINE_LABEL: label },
    })
  } finally {
    fs.rmSync(temporary, { recursive: true, force: true })
  }
}

if (require.main === module) {
  try {
    process.exitCode = main()
  } catch (error) {
    process.stderr.write(`${error.name}: ${error.message}\n`)
    process.exitCode = 2
  }
}
