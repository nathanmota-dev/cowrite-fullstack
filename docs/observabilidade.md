# Observabilidade: OpenTelemetry, Collector e Grafana

## Resumo

- A API (`@cowrite/api`) usa o **OpenTelemetry SDK** para gerar os três sinais: **traces**, **métricas** e **logs**.
- Os três saem por **OTLP/HTTP Protobuf** para um único endereço: o **OTel Collector** (`http://localhost:4318`).
- O Collector encaminha cada sinal para seu armazenamento: **Tempo** (traces), **Loki** (logs) e **Prometheus** (métricas).
- O **Grafana não guarda nada**: ele apenas consulta Tempo, Loki e Prometheus, ligando traces e logs pelo `trace_id`.
- Em desenvolvimento, tudo (Collector + Tempo + Loki + Prometheus + Grafana) roda em um único container: `grafana/otel-lgtm:0.41.2` no `docker-compose.yml`.

## Arquitetura

```mermaid
flowchart LR
    API["Cowrite API (Node 24 + Fastify 5)"]

    subgraph LGTM["container cowrite-otel-lgtm (docker compose)"]
        direction LR
        Collector["OTel Collector (OTLP 4317/4318)"]
        Tempo[("Tempo - traces")]
        Loki[("Loki - logs")]
        Prometheus[("Prometheus - metricas")]
        Grafana["Grafana (visualizacao)"]

        Collector -->|traces| Tempo
        Collector -->|logs| Loki
        Collector -->|metricas| Prometheus
        Grafana -.->|consulta| Tempo
        Grafana -.->|consulta| Loki
        Grafana -.->|consulta| Prometheus
    end

    API -->|"OTLP HTTP/Proto (localhost:4318)"| Collector
    Dev(["Voce no navegador"]) -->|"http://localhost:3001"| Grafana
```

Setas cheias são **push** (a API envia para o Collector e o Collector envia para os bancos). Setas tracejadas são **pull** (o Grafana consulta quando você abre uma query ou painel).

O envio ocorre em segundo plano e nunca bloqueia a resposta HTTP. Se o container `otel-lgtm` estiver desligado, os exporters descartam os lotes e a API continua funcionando normalmente.

## Como usar (sem subir o Postgres local)

Como o desenvolvimento usa o PostgreSQL no Neon (`DATABASE_URL` em `server/api/.env`), suba **apenas** o container `otel-lgtm`:

```bash
pnpm obs:up          # docker compose up -d otel-lgtm (nao inicia postgres)
pnpm dev:api         # em dev, ja envia OTLP para http://localhost:4318
```

Para parar o container de observabilidade:

```bash
pnpm obs:down        # docker compose stop otel-lgtm
```

Abra **http://localhost:3001** (login anônimo com papel de admin, escutando somente em `127.0.0.1`).

Para explorar os sinais:

1. Menu **Explore**.
2. No seletor de data source no topo, troque `-- Grafana --` por **Tempo**, **Loki** ou **Prometheus**.
3. Mude o editor para modo texto: em Prometheus e Loki, troque **Builder** por **Code**; no Tempo, abra a aba **TraceQL**.
4. Ajuste a janela de tempo (ex.: *Last 1 hour*) e clique em **Run query**.

### Consultas prontas

```traceql
# Tempo: todos os traces da API
{resource.service.name="cowrite-api"}

# Tempo: traces de salvamento de conteúdo de documento
{resource.service.name="cowrite-api" && name="collab.flush"}

# Tempo: traces de login por email e senha
{resource.service.name="cowrite-api" && span.http.route="/api/auth/sign-in/email"}

# Tempo: conexões de colaboração recusadas
{resource.service.name="cowrite-api" && name="collab.upgrade" && span.cowrite.collab.outcome!="Accepted"}

# Tempo: traces que terminaram com erro interno (5xx)
{resource.service.name="cowrite-api" && status=error}
```

```logql
# Loki: todos os logs da API
{service_name="cowrite-api"}

# Loki: todos os logs de uma requisição específica (mesmo trace_id do Tempo)
{service_name="cowrite-api"} | trace_id="<id do trace>"

# Loki: erros e avisos (4xx/5xx)
{service_name="cowrite-api"} | detected_level=~"warn|error|fatal"

# Loki: eventos de documentos e compartilhamento
{service_name="cowrite-api"} |= "document"
```

```promql
# Prometheus: requisições por rota na última hora
sum by (http_route) (increase(http_server_request_duration_seconds_count{service_name="cowrite-api"}[1h]))

# Prometheus: latência p95 por rota
histogram_quantile(0.95, sum by (le, http_route) (rate(http_server_request_duration_seconds_bucket{service_name="cowrite-api"}[5m])))

# Prometheus: latência p95 de queries SQL por operação
histogram_quantile(0.95, sum by (le, db_operation_name) (rate(db_client_operation_duration_seconds_bucket{service_name="cowrite-api"}[5m])))

# Prometheus: conexões de colaboração e salas, somando as instâncias
sum(cowrite_collab_open_connections{service_name="cowrite-api"})
sum(cowrite_collab_active_rooms{service_name="cowrite-api"})

# Prometheus: contadores de negócio
cowrite_documents_created_total
cowrite_collab_updates_received_total
cowrite_collab_rate_limited_total
cowrite_collab_rate_limit_closed_total
cowrite_sharing_members_invited_total
cowrite_sharing_links_created_total
```

> Em `development`, as métricas saem a cada **15 segundos** (`60 s` em produção ou configurável via `OTEL_METRIC_EXPORT_INTERVAL`). Em `rate()`/`increase()`, prefira janelas de `[5m]`.

## Portas e variáveis de ambiente

| Serviço | Host | Container | Uso |
|---|---|---|---|
| Grafana | `127.0.0.1:3001` | `3000` | Interface web (admin anônimo local) |
| OTLP gRPC | `127.0.0.1:4317` | `4317` | Alternativa gRPC |
| OTLP HTTP | `127.0.0.1:4318` | `4318` | Endpoint usado pela API (`otlp-proto`) |

Variáveis suportadas em `server/api/.env`:

- `OTEL_SERVICE_NAME` (padrão `cowrite-api`)
- `OTEL_EXPORTER_OTLP_ENDPOINT` (em `development`, padrão `http://localhost:4318`; em `production`, opt-in)
- `OTEL_SDK_DISABLED` (`true` desliga o SDK; em `NODE_ENV=test` o SDK fica sempre desligado)
- `OTEL_METRIC_EXPORT_INTERVAL` (ms; padrão `15000` em dev, `60000` em prod)
- `LOG_LEVEL` (padrão `info`)

Os dados ficam no volume `otel-lgtm-data` e sobrevivem a `pnpm obs:down`.

## O que a API envia

Configuração em `server/api/src/common/telemetry/` (`sdk.ts`, `fastify-telemetry-plugin.ts`, `postgres-instrumentation.ts`, `otel-log-stream.ts`, `metrics.ts`).

### Traces

- **HTTP (Fastify):** um span `SERVER` por requisição com `http.request.method`, `http.route`, `url.path` (redigido) e `http.response.status_code`. Rotas `/api/auth/*` do Better Auth são normalizadas para o endpoint real (`/api/auth/sign-in/email`, `/api/auth/reset-password/:token`, etc.). Rotas `/health`, `/docs/*` e `/api/auth/open-api/generate-schema` ficam fora do Tempo para evitar ruído.
- **Auth e permissão:** spans filhos `auth.require_session` e `auth.resolve_document_role` com IDs e papéis (sem PII).
- **Domínio:** spans filhos em documentos (`documents.create`, `documents.list`, `documents.rename`, `documents.delete`, `collab.load`, `collab.flush`, `collab.reconcile`), compartilhamento (`sharing.list_members`, `sharing.invite_member`, `sharing.update_member_role`, `sharing.remove_member`, `sharing.list_links`, `sharing.create_link`, `sharing.revoke_link`), administração de usuários (`users.list`, `users.get`, `users.update`, `users.delete`, `users.list_sessions`, `users.revoke_session`, `users.revoke_sessions`) e email (`email.send`).
- **Colaboração:** um span `collab.upgrade` por tentativa de abrir o WebSocket em `/collab/:documentId`. Ele é a raiz do trace, porque o upgrade não passa pelo Fastify. `cowrite.collab.outcome` diz o resultado: `Accepted`, `UnknownPath`, `InvalidOrigin`, `NoSession`, `NoRole`, `InvalidHandshake`, `ClientGone` (saiu durante as checagens), `ShuttingDown` ou `UnexpectedError`. Uma conexão aceita leva também `cowrite.document.role` e `cowrite.document.via_link`.
- **PostgreSQL (`postgres.js` v4):** um span `CLIENT` por query SQL via `node:diagnostics_channel` (`postgres:query`), com o texto SQL parametrizado (`$1`, `$2` — nunca os valores).
- **HTTP de saída (`undici` / `fetch`):** chamadas ao Resend ganham span `CLIENT` filho de `email.send` via `@opentelemetry/instrumentation-undici`.

### Métricas

- **HTTP:** `http_server_request_duration_seconds` (histograma por `http_request_method`, `http_route`, `http_response_status_code`, incluindo `/health`) e `http_server_active_requests`.
- **Banco de dados:** `db_client_operation_duration_seconds` por `db_operation_name`, `db_namespace` e `error_type`.
- **Colaboração** (sem labels; cada instância conta as suas):
  - `cowrite_collab_open_connections`: conexões WebSocket abertas (uma por aba)
  - `cowrite_collab_active_rooms`: documentos com pelo menos uma conexão aberta
- **Runtime Node.js:** event loop delay/utilization, GC e heap via `@opentelemetry/instrumentation-runtime-node`.
- **Negócio** (meter `cowrite-api`, **nunca** leva IDs como label para evitar explosão de cardinalidade):
  - `cowrite_documents_created_total`
  - `cowrite_documents_renamed_total`
  - `cowrite_documents_deleted_total`
  - `cowrite_collab_updates_received_total`, `cowrite_collab_updates_denied_total` e `cowrite_collab_batch_duration_seconds`
  - `cowrite_collab_rate_limited_total` (`kind`: `sync` | `awareness`): mensagens descartadas pelo rate limit por conexão
  - `cowrite_collab_rate_limit_closed_total`: conexões fechadas com `4429` por ficarem acima do limite por 5 s
  - `cowrite_sharing_members_invited_total` (`role`)
  - `cowrite_sharing_members_role_updated_total` (`role`)
  - `cowrite_sharing_members_removed_total` (`removal_type`: `owner` | `self`)
  - `cowrite_sharing_links_created_total` (`role`)
  - `cowrite_sharing_links_revoked_total`
  - `cowrite_auth_emails_dispatched_total` (`template`, `outcome`)
  - `cowrite_users_role_updated_total` (`role`)
  - `cowrite_users_deleted_total`
  - `cowrite_users_sessions_revoked_total` (`scope`: `one` | `all`)

### Logs

Todo log do Pino (`request.log` e `VAppLogger`) sai no `stdout` em JSON e é encaminhado via OTLP para o Loki, levando `trace_id` e `span_id` do span ativo (inclusive `incoming request`, eventos de domínio, erros e `request completed`).

A colaboração registra `collab connection opened`, `collab connection refused` (com `reason`), `collab connection rate limited` (com `kind`, antes de fechar com `4429`) e `collab connection closed` (com `closeCode`: `1001` é a instância encerrando, `1006` é queda sem despedida, como a do heartbeat, `4429` é o rate limit). Nenhuma leva o token de `?link=`.

## Dados sensíveis

- Spans HTTP **nunca** gravam headers (cookies de sessão), body ou tokens de query.
- URLs em logs e traces passam por `FRedactSensitiveUrl`, redigindo `?link=`, `?token=` e `/api/auth/reset-password/<token>`.
- Queries SQL vão somente com placeholders (`$1`, `$2`), nunca com os valores dos parâmetros.
- Logs de domínio carregam apenas IDs, papéis e códigos de erro — nunca senhas, emails, cookies, tokens de compartilhamento, títulos ou conteúdo de documentos.
- Sem `RESEND_API_KEY` (dev), o link do email continua aparecendo no `stdout` local para facilitar testes, mas **não** é enviado ao Loki (vai apenas o evento sanitizado `{ emailTemplate, delivery: 'console' }`).
