<p align="center">
  <img src="web/public/logo.png" alt="Cowrite logo" width="88" />
</p>

<h1 align="center">Cowrite</h1>

<p align="center">A real-time document editor for writing together.</p>

Cowrite brings your documents and the ones shared with you into one place. Open
a document, invite others, and see everyone's changes in the same editor.

## What it does

- **Create and organize documents** with a rich-text editor.
- **Edit together** and see other people's names, cursors, and selections in real time.
- **Share by invitation or link** with viewer, commenter, and editor roles. Public links allow anonymous guests.
- **Keep editing through brief connection drops**. With the tab open, Cowrite sends pending changes when you reconnect and confirms when they've been saved.

Version history and the ability to ask questions about your documents and get
answers with citations are planned. [Project specification and roadmap](SPEC.md#fases)

## Stack and folder structure

The frontend uses React, Vite, TanStack Router, Tiptap, and Tailwind CSS. The API
uses Fastify, Better Auth, and Drizzle with PostgreSQL. Real-time collaboration
uses Yjs and WebSockets, with Redis distributing events across API instances.

The monorepo uses pnpm workspaces and Turborepo.

```text
.
├── web/            # React application
├── contracts/      # Shared Zod schemas and types
├── server/
│   └── api/        # API and real-time collaboration
├── tools/          # Code quality and performance tooling
└── docs/           # Technical documentation
```

## Run locally

You'll need Node.js 24, Corepack, and Docker Compose for Redis.

```bash
corepack enable pnpm
pnpm install
cp server/api/.env.example server/api/.env
cp web/.env.example web/.env
```

In `server/api/.env`, set `DATABASE_URL` to your Neon connection string and
`BETTER_AUTH_SECRET` to the output of `openssl rand -base64 32`. The sample
configuration points Redis to `redis://127.0.0.1:6379`. If `RESEND_API_KEY` is
empty, sign-in links appear in the API logs.

```bash
pnpm redis:up
pnpm dev
```

- [Web app](http://localhost:5173)
- [API documentation](http://localhost:3333/docs)

See the [script reference](AGENTS.md#scripts) for tests, database commands, and
quality checks. The [observability guide](docs/observabilidade.md) covers the
local Grafana setup.
