## Cowrite

Um editor de documentos estilo Google Docs / Notion em que várias pessoas editam o mesmo documento ao mesmo tempo, com uma IA que responde perguntas sobre os documentos a que a pessoa tem acesso.

O spec completo está em `SPEC.md`: requisitos, arquitetura, permissões, modelo de dados, decisões e o status de cada fase. Leia a seção que a tarefa toca antes de mudar comportamento, e atualize o `SPEC.md` quando uma decisão mudar ou uma fase avançar. Setup e estrutura de pastas estão no `README.md`.

## Requisitos (MVP)

- CRUD de documentos ("meus documentos" e "compartilhados comigo"; sem workspaces).
- Edição em tempo real com cursores, seleções e nomes de quem está no documento.
- Compartilhar por convite ou link, com papel: viewer, commenter, editor (owner é o dono).
- Link público dá identidade de convidado anônimo ("Coelho Anônimo", cor própria).
- Alguns segundos offline sem perder edições.
- Histórico de versões: listar e restaurar snapshots.
- IA "pergunte aos seus docs", citando o bloco de origem.

Invariantes que nenhuma mudança pode quebrar:

- O servidor nunca confia no cliente para permissão: update de quem não é editor é descartado.
- Nenhuma edição confirmada se perde se uma instância cair.
- Roda com N instâncias da API atrás de um load balancer.

## Stack

- Front: React + Vite, TanStack Router e Query, Tiptap, Tailwind, React Hook Form + Zod.
- API: Fastify + Zod, com auth (Better Auth), documentos e colaboração (`ws` + Yjs/y-protocols) no mesmo processo.
- Dados: PostgreSQL + Drizzle + pgvector; snapshots no Cloudflare R2; Redis para pub/sub e BullMQ.
- AI Service: serviço separado, chamado só pela API.
- Monorepo pnpm + Turborepo; DTOs compartilhados em `contracts`.
