# Cowrite

Monorepo com pnpm workspaces + Turborepo.

```
.
├── web/            # front: Vite + React + TS + Tailwind + shadcn/ui + TanStack Router + RHF + Zod
├── contracts/      # schemas Zod / DTOs compartilhados entre web e server
└── server/
    ├── api/        # Node + Fastify + TS + Zod + Drizzle (Postgres)
    └── ai/         # (futuro) serviço de IA em Python, fora do workspace do pnpm
```

## Setup

```bash
corepack enable pnpm
pnpm install
pnpm redis:up        # sobe só o Redis local, sem persistência
pnpm dev             # sobe web (5173) e api (3333)
```

Variáveis de ambiente: copie `server/api/.env.example` e `web/.env.example` para `.env`.
Para parar apenas o Redis, use `pnpm redis:down`. Configure `REDIS_URL=redis://127.0.0.1:6379` na API.
Na API, `BETTER_AUTH_SECRET` é obrigatória (`openssl rand -base64 32`). Sem `RESEND_API_KEY`,
os emails de login não são enviados: o link aparece no log da API.

O desenvolvimento usa o Neon em `DATABASE_URL`. Os testes da API precisam do Redis local e de um Postgres local na porta 5432 (`pnpm db:up` apenas para testes). O Postgres é
real: o banco `cowrite_test` é criado e migrado sozinho quando o `pnpm test` roda.

Para virar admin, promova o usuário direto no banco:

```sql
UPDATE "user" SET role = 'admin' WHERE email = 'voce@exemplo.com';
```

## Scripts

| Comando          | O que faz                 |
| ---------------- | ------------------------- |
| `pnpm dev`       | todos os apps em modo dev |
| `pnpm dev:web`   | só o front                |
| `pnpm dev:api`   | só a API                  |
| `pnpm build`     | build de tudo                         |
| `pnpm typecheck` | checagem de tipos de tudo             |
| `pnpm quality:reports` | coverage e relatório do Biome das duas camadas (precisa do Postgres de teste e do Redis) |
| `pnpm quality:check` | quality gate das duas camadas contra o baseline (`quality:backend` / `quality:frontend` para uma só) |
| `pnpm quality:baseline` | regrava `tools/quality-gate/quality-baseline.json` com as métricas atuais |
| `pnpm bench`     | microbenchmarks (`*.bench.ts`) das duas camadas |
| `pnpm perf:check` | mede a `main` e a árvore atual nesta máquina e compara (`--base <ref>` para outra base) |
| `pnpm obs:up`    | sobe o Grafana LGTM (`otel-lgtm`)     |
| `pnpm obs:down`  | para o Grafana LGTM (`otel-lgtm`)     |

### Quality gate e performance

Cada PR roda o quality gate por camada (job `quality` do Backend CI e do Frontend CI) e o workflow
Performance. O gate compara coverage, Biome, duplicação e tamanho de arquivos e funções com o
baseline commitado no commit base do PR: nada pode piorar. Depois do merge, o workflow
`Promote quality baseline` mede a `main` de novo e o bot commita o baseline quando alguma
métrica melhorou. O workflow `PR Validation` mantém um comentário no PR com os relatórios.
Os scripts ficam em `tools/quality-gate/` e a decisão está no `SPEC.md` (decisão 19).

Docs da API (Swagger + Scalar): http://localhost:3333/docs
Observabilidade (Grafana LGTM): http://localhost:3001 — guia e consultas em `docs/observabilidade.md`.

Banco (rodar em `server/api`): `pnpm db:generate`, `pnpm db:migrate`, `pnpm db:push`, `pnpm db:studio`.

## Serviço de IA (futuro)

Vai morar em `server/ai/` e ter seu próprio gerenciador (ex.: `uv`). Como não tem
`package.json`, o pnpm ignora a pasta. Para compartilhar contratos com o Python,
dá para gerar JSON Schema a partir dos schemas Zod (`z.toJSONSchema`) e gerar os
modelos Pydantic a partir dele.

## Edição simultânea

O editor mantém um Y.Doc na aba. Depois de uma queda de rede, a sincronização envia as
alterações pendentes. Fechar a aba offline perde essas alterações. O editor avisa
quando está offline ou reconectando. A API grava no Postgres em lotes de até 500 ms ou 50 updates.
O editor confirma “Salvo” quando o Postgres grava as alterações da pessoa.
Se a API e o navegador caírem juntos nessa janela e nenhuma réplica tiver recebido
o lote, as últimas mudanças podem se perder. Uma falha do banco prolonga a janela
até a gravação ser bem-sucedida.

### Conversão de documentos antigos

1. Pare todas as instâncias da API e crie um branch de backup no Neon. Confira o destino
   de `DATABASE_URL`. Mantenha a API parada até terminar a conferência, pois o conversor
   pula documentos que já tenham qualquer registro no log.
2. Se a migration 0004 ainda estiver pendente, use a revisão do PR #15, que termina na
   0004. Com autorização específica, rode `pnpm --filter @cowrite/api db:migrate`.
   A 0004 cria `doc_updates` e preserva `document_contents`. O comando aplica todas as
   migrations pendentes da revisão em uso.
3. Em `server/api`, com autorização específica, rode
   `pnpm exec tsx --env-file=.env src/scripts/migrate-document-contents.ts --dry-run`.
   Confira os totais. Com nova autorização, execute o mesmo comando sem `--dry-run`.
   Corrija eventuais falhas e repita. As linhas já convertidas serão puladas.
4. Verifique que a consulta abaixo retorna zero linhas. Compare amostras do texto e da
   formatação com o original antes de liberar a edição.

   ```sql
   SELECT c.document_id FROM document_contents c
   WHERE NOT EXISTS (SELECT 1 FROM doc_updates u WHERE u.document_id = c.document_id);
   ```

5. Com os dados conferidos e nova autorização para o Neon, volte à revisão que inclui a
   0005 e rode `pnpm --filter @cowrite/api db:migrate`. A 0005 mantém `document_contents`
   e aborta se algum documento legado estiver sem registro em `doc_updates`. Se isso
   acontecer, corrija as pendências antes de tentar de novo.
