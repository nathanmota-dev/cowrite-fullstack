---
name: git-pr-conventions
description: Apply this repository's conventions when naming branches, writing commits, and drafting pull-request titles and English descriptions, including the validation commands a PR must report.
---

# Git, Commit, and Pull Request Conventions

Use this skill when creating or reviewing a branch name, commit message, pull-request title, or pull-request description.

This skill defines naming and writing conventions. It does not by itself authorize creating commits, pushing branches, or opening pull requests. Perform those mutations only when the user explicitly asks for them.

## Branch names

Use this shape:

```text
<type>/<short-kebab-case-name>
```

Choose the prefix from the primary purpose of the work:

| Work | Branch prefix | Example |
| --- | --- | --- |
| New product capability | `feat/` | `feat/user-signup` |
| Bug correction | `fix/` | `fix/session-expiration` |
| Maintenance, dependencies, or tooling | `chore/` | `chore/update-dependencies` |
| Internal restructuring | `refactor/` | `refactor/user-repository` |
| Performance improvement | `perf/` | `perf/session-lookup` |
| Documentation | `docs/` | `docs/agents-guide` |
| Tests only | `test/` | `test/auth-routes` |
| CI workflow changes | `ci/` | `ci/pnpm-check` |

Keep the name lowercase, concise, and separated with hyphens. Describe the outcome or area, not a sentence. Use `feat/`, not `feature/`. Use one branch for one coherent change. If the user asks to create the branch, use `git switch -c <branch-name>` after confirming the intended base; otherwise provide the proposed name without changing Git state.

## Commit messages

Use this shape:

```text
<type>(<optional-scope>): <imperative subject>
```

Rules:

- Write the entire commit message in lowercase, including the type, scope, and acronyms (for example, `api` and `crud`), with no period at the end.
- Write the subject in English and limit the entire commit message to six words maximum, counting the type/scope prefix as one word.
- Start with a concrete imperative verb such as `add`, `fix`, `update`, `extract`, `optimize`, `remove`, or `restore`.
- Keep one logical change per commit. Use a scope only when it makes the affected area clearer; the workspace names make good scopes (`web`, `api`, `contracts`).
- Do not use vague subjects such as `changes`, `adjustments`, or `updates` without saying what changed.
- Never add `Co-Authored-By` or any AI attribution trailer.

Use these types:

| Type | Use for |
| --- | --- |
| `feat` | A new user-visible capability or behavior |
| `fix` | A correction to incorrect behavior |
| `chore` | Dependencies, maintenance, generated files, or tooling |
| `refactor` | Internal restructuring without changing behavior |
| `perf` | A performance improvement |
| `docs` | Documentation-only changes |
| `style` | Formatting without behavior changes |
| `test` | Tests or test infrastructure without product changes |
| `ci` | Continuous-integration workflow changes |
| `revert` | Reverting an earlier change |

Examples:

```text
feat: add user signup
fix(api): return 404 for deleted users
chore: update drizzle packages
refactor(web): extract api client
perf: cache active sessions
docs: add agents guide
test(api): cover error handler
revert: restore users endpoint
```

## Pull-request titles

Use this shape:

```text
<Kind> - <imperative summary>
```

The kind is written in English and title-cased, while the summary uses concise sentence case. Map the branch or primary commit type as follows:

| Commit/branch type | PR kind |
| --- | --- |
| `feat` | `Feature` |
| `fix` | `Fix` |
| `chore` | `Chore` |
| `refactor` | `Refactor` |
| `perf` | `Performance` |
| `docs` | `Docs` |
| `style` | `Style` |
| `test` | `Test` |
| `ci` | `CI` |
| `revert` | `Revert` |

Keep the summary imperative, specific, and free of a trailing period. Prefer one primary outcome per PR. Examples:

```text
Feature - Add user signup with email confirmation
Fix - Return 404 for deleted users
Chore - Update Drizzle packages
Refactor - Extract the web API client
Docs - Add agents guide and skills
```

## Pull-request descriptions

Write the description in English. Keep the content factual and use bullets for both the change summary and validation. Never add an AI attribution line. Start from this template:

```markdown
## What was done

- <Completed change>
- <Completed change>

## Validation

- `pnpm lint` — <passed, failed, or not run with a reason>
- `pnpm typecheck` — <passed, failed, or not run with a reason>
- `pnpm test` — <passed, failed, or not run with a reason>
- `pnpm build` — <passed, failed, or not run with a reason>
```

For any change to source code, run all four from the repository root. `pnpm check` runs them in one go through Turborepo, but report each one with its own result:

| Command | Checks |
| --- | --- |
| `pnpm lint` | Biome: lint rules, naming conventions, formatting, import order |
| `pnpm typecheck` | `tsc --noEmit` in every workspace |
| `pnpm test` | Vitest unit tests in every workspace |
| `pnpm build` | Production build of every app |

Extra checks, when they apply:

- A database schema change (`server/api/src/db/schema.ts`): run `pnpm db:generate` in `server/api`, commit the generated migration, review its SQL, and apply it with `pnpm db:migrate` against the local database (`pnpm db:up` first).
- New or changed endpoints: list the manual checks that were done (Scalar at `/docs` or a curl flow) with their real outcome.
- A change to a service outside the pnpm workspace (for example a Python service under `server/`): run that service's own lint, type and test commands and list them too.

List each command that was actually run and include its result. Never mark a validation command as passed based only on expectation or a previous run. If a check was not run, say so explicitly instead of presenting the PR as fully validated. Documentation-only changes need no build or tests; say so in the Validation section.

## Working sequence

When preparing a change:

1. Inspect `git status --short --branch` and the diff before choosing a name or writing a summary.
2. Select the branch prefix from the primary purpose and use a concise kebab-case name.
3. Keep each commit atomic and format its subject using Conventional Commits.
4. Run the validation above and record the real results in the PR body.
5. Draft the PR title with the `Kind - Summary` format and the body with `What was done` and `Validation` sections.
6. Push or open the PR only when explicitly requested; do not claim that an external action happened if it was only drafted.
