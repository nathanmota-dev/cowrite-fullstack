## Cowrite

A Google Docs / Notion style document editor where several people edit the same document at the same time, with an AI that answers questions about the documents the person has access to.

The full spec is in `SPEC.md`: requirements, architecture, permissions, data model, decisions, and the status of each phase. Read the section the task touches before changing behavior, and update `SPEC.md` when a decision changes or a phase moves forward. Setup and folder structure are in `README.md`.

## Requirements (MVP)

- Document CRUD ("my documents" and "shared with me"; no workspaces).
- Real-time editing with the cursors, selections, and names of everyone in the document.
- Sharing by invite or link, with a role: viewer, commenter, editor (owner is the creator).
- A public link gives an anonymous guest identity ("Coelho Anônimo", with its own color).
- A few seconds offline without losing edits.
- Version history: list and restore snapshots.
- "Ask your docs" AI, citing the source block.

Invariants that no change may break:

- The server never trusts the client for permissions: an update from someone who is not an editor is discarded.
- No confirmed edit is lost if an instance goes down.
- Runs with N API instances behind a load balancer.

## Stack

- Front end: React + Vite, TanStack Router and Query, Tiptap, Tailwind, React Hook Form + Zod.
- API: Fastify + Zod, with auth (Better Auth), documents, and collaboration (`ws` + Yjs/y-protocols) in the same process.
- Data: PostgreSQL + Drizzle + pgvector; snapshots in Cloudflare R2; Redis for pub/sub and BullMQ.
- AI Service: a separate service, called only by the API.
- pnpm + Turborepo monorepo; shared DTOs in `contracts`.

## Development database

- The development Postgres is on Neon, through `DATABASE_URL` in `server/api/.env`, not in Docker: a local container uses too many resources, and the data created in development will be kept for the deploy. Do not assume that a Postgres running locally is the development database, and do not run `pnpm db:up` for development.
- Docker Compose itself is allowed. The `postgres` service stays in `docker-compose.yml` but is not used in development; Redis, once the collaboration work adds it, is the only container meant to run in day-to-day development. Start services by name, never with a bare `docker compose up`.
- `pnpm --filter @cowrite/api db:migrate` changes that Neon database. Confirm with the user before running it.
- To check something by hand, use the API that is already running (http://localhost:3333) instead of starting another one.
- Exception: the API tests (`pnpm test`) use a local Postgres at `localhost:5432` (database `cowrite_test`, set in `server/api/vitest.config.ts`), never Neon.

## Before finishing a task that touches the front end (`web/`)

1. Run `pnpm --filter @cowrite/web lint`, `pnpm --filter @cowrite/web test`, and `pnpm --filter @cowrite/web build`; all three must pass.
2. Test the change in the browser with `agent-browser` (run `agent-browser --help` for its commands), against `pnpm dev` (web at http://localhost:5173, API at http://localhost:3333):
   - Walk through the full flow that the change touches, as a real user would, from the entry point to the end result (for example, from the document list through opening, editing, and sharing a document to seeing a restored version), with each role the change affects (owner, editor, commenter, viewer, and the anonymous guest from a public link).
   - When the change involves collaboration, open the same document in two sessions at the same time (different users) and check that edits, cursors, selections, and names show up in both.
   - Check that the flow is intuitive: the next step is obvious, labels and feedback messages are clear, loading, empty, and error states are shown, and nothing is confusing or hidden.
   - Look for edge cases: invalid and empty input, double clicks and repeated submissions, back and refresh in the middle of a flow, an expired session, going offline for a few seconds and coming back, API errors, direct URL access without permission (for example, a viewer trying to edit), and narrow (mobile) screens.
   - Check the browser console for errors and warnings.
3. For each problem found, fix it and add a test that covers it, then run the commands in step 1 again and repeat the browser check of the affected flow.
4. In the final message, list what was tested in the browser, the problems found, and how each was fixed.
