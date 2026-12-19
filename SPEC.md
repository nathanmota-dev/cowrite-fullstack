# Cowrite: spec

Fonte da verdade do produto e da arquitetura: requisitos, desenho do sistema, decisões e evolução. O `AGENTS.md` traz só o resumo e aponta para cá. Quando uma decisão mudar ou uma fase avançar, atualize este arquivo.

## Requisitos

Um editor de documentos estilo Google Docs / Notion em que várias pessoas editam o mesmo documento ao mesmo tempo, com uma IA que responde perguntas sobre os documentos a que a pessoa tem acesso.

### Funcionais (MVP)

- Criar, listar, renomear e apagar documentos. A lista separa "meus documentos" (sou o dono) de "compartilhados comigo" (convites que recebi); não há workspaces.
- Editar texto em tempo real com várias pessoas, vendo cursores, seleções e nomes de quem está no documento.
- Compartilhar por convite (usuário + papel) ou por link com papel: leitor, comentador ou editor.
- Acesso anônimo via link público: o visitante recebe uma identidade de convidado ("Coelho Anônimo", cor própria).
- Funcionar offline por alguns segundos sem perder edições: reconectar e sincronizar.
- Histórico de versões: listar snapshots e restaurar um.
- IA: "pergunte aos seus docs", com resposta citando o bloco de origem.

### Não funcionais

- Latência de propagação de uma edição entre dois clientes: alvo abaixo de 150 ms na mesma região.
- Nenhuma edição confirmada pode ser perdida se uma instância cair.
- Rodar com N instâncias do servidor de colaboração atrás de um load balancer.
- O servidor nunca confia no cliente para permissão: leitor que manda update tem o update descartado.

### Fora do escopo do MVP

- Comentários inline, menções e notificações.
- Agente de IA editando o documento ao vivo (v2).
- Apps mobile e modo offline de longa duração.
- Importar e exportar (Markdown, PDF).

## Visão geral

Uma API central concentra auth, documentos e colaboração, e roda em N instâncias sincronizadas pelo Redis. A IA fica num serviço separado, que só a API chama. A compactação fica num worker, que recebe trabalho pela fila. Assim, nenhuma chamada lenta fica no caminho de uma edição.

```
            web (Vercel)
               │  HTTPS + WebSocket (/collab)
               ▼
      ┌──── load balancer ────┐
      ▼                       ▼
   api #1  ◄── Redis pub/sub ──►  api #2      ──► AI Service
      │          + BullMQ           │                │
      └──────┬──────────────────────┘                │
             ▼                                       ▼
   Postgres (metadados, log de updates, pgvector)  ◄─┘
   R2 (snapshots e versões)  ◄── worker (compactação, versões)
```

## Stack

TypeScript em tudo, com um pacote compartilhado de schemas Zod (`contracts`) para que API, colaboração e front validem com os mesmos tipos.


| Camada             | Escolha                                   | Por quê                                                                                       |
| ------------------ | ----------------------------------------- | --------------------------------------------------------------------------------------------- |
| Front              | React + Vite, TanStack Query, Tiptap      | Tiptap tem binding oficial com Yjs e awareness                                                |
| UI                 | Tailwind + shadcn/ui (Radix, preset Nova) | Componentes acessíveis copiados para o repo (`web/src/components/ui`), sem lib de UI fechada   |
| CRDT               | Yjs + y-protocols                         | Padrão de mercado em JS; o protocolo de sync é pequeno o bastante para implementar o servidor |
| API central        | Fastify + Zod (fastify-type-provider-zod) | Auth, documentos e colaboração como módulos de um processo só                                 |
| Colaboração        | Módulo da API: `ws` + y-protocols         | Mesma origem da API: o cookie de sessão chega no handshake sem configuração extra             |
| AI Service         | Serviço separado (Fastify + AI SDK)       | Chamadas longas ao LLM não prendem a API, e uma falha da IA não derruba a edição              |
| Auth               | Better Auth                               | Sessão por cookie e plugin de usuário anônimo                                                 |
| Banco              | PostgreSQL + Drizzle + pgvector           | Metadados, permissões, log de updates recentes e embeddings                                   |
| Arquivos           | Cloudflare R2 (SDK do S3)                 | Snapshots e versões dos documentos; plano gratuito                                            |
| Cache e mensageria | Redis: pub/sub + BullMQ                   | Já usado no Ticketer; uma dependência a menos                                                 |
| Observabilidade    | OpenTelemetry + Grafana LGTM              | Traces, métricas e logs estruturados da API (e futuramente AI Service e worker) via OTLP     |
| Infra local        | Docker Compose                            | Postgres, Redis, MinIO no lugar do R2 e duas instâncias da API                                |


### Design system

Os tokens ficam em `web/src/index.css`, como variáveis CSS do shadcn, nos temas claro e escuro. O detalhe das telas de login e cadastro (estados, mensagens, carrossel) está em `web/DESIGN.md`. A landing (`/`) segue a mesma linguagem e tem navbar e footer próprios; as páginas logadas usam o `AppHeader` (logo que volta para `/home`, ações da página e "Sair"). Resumo:

- **Superfícies neutras**, com um leve tom frio no escuro. O `primary` é monocromático (preto no claro, branco no escuro) e vai na ação principal da tela.
- **`brand` (índigo) é o único acento:** logo, destaques e anel de foco (`ring`).
- **`presence-1` a `presence-6`** colorem cursores e avatares de quem está no documento, nessa ordem.
- **Tema:** só escuro. O `ThemeProvider` (`next-themes`) força a classe `dark` no `<html>`, que já vem no `index.html` para não piscar claro. Os tokens do tema claro e o `ThemeToggle` (alterna num clique, sem menu) continuam no código, sem uso, caso o tema claro volte.
- **Fontes:** Geist no texto e Bricolage Grotesque nos títulos (`font-heading`). Palavras em destaque num título usam a cor `brand` com um sublinhado desenhado à mão. Ícones: Lucide.

A estrutura de pastas do monorepo está no `README.md`. Pastas planejadas que ainda não existem: `server/worker` (BullMQ: compactação e versões) e `server/ai` (AI Service).

## Identidade e permissões

Toda conexão tem uma identidade e um papel, com ou sem login. Login só é exigido para criar documentos e usar IA.

### Identidade

- Usuário logado: sessão do Better Auth em cookie (dura 7 dias e é renovada a cada 1 dia de uso).
- Convidado: quem abre um link de compartilhamento sem sessão entra pelo plugin anônimo do Better Auth, que cria um usuário `isAnonymous` com um nome de animal sorteado ("Coelho Anônimo") e um email único que não recebe mensagens (`@anonymous.placeholder.invalid`). Ele só acessa documentos pelo link: não cria nem lista documentos, não usa IA e não pode ser convidado (`FRequireAccount` responde `403 AccountRequired`). Se ele entrar ou criar conta depois, o usuário anônimo é apagado e a sessão passa a ser a da conta; levar a autoria das edições junto fica para a colaboração.
- Cor de presença: derivada do id do usuário (`FPresenceColor`, de `presence-1` a `presence-6`), igual para contas e convidados, sem coluna no banco.
- Front e API no mesmo domínio-pai (`app.nathanmota.dev` e `api.nathanmota.dev`, com a colaboração em `/collab`) para o cookie chegar no handshake do WebSocket sem virar cookie de terceiros.

### Login

Rotas do Better Auth em `/api/auth/*`, servidas pela API. Elas respondem e se documentam no formato do Better Auth (corpo de erro próprio e uma fonte "Auth" no Scalar em `/docs`); as rotas nossas seguem o formato do projeto. Rotas nossas que exigem login usam o `preHandler` `FRequireSession`, que responde 401 `Unauthorized`.

- **Email e senha:** confirmação de email obrigatória. O cadastro manda o link de confirmação; o login antes de confirmar responde 403 e reenvia o link. Abrir o link confirma e já entra. Cadastro com email existente responde igual a um cadastro novo, para não revelar quem tem conta.
- **Magic link:** link por email, vale 5 min e um uso só. Email sem conta cria a conta já confirmada.
- **Esqueci a senha:** link por email; redefinir derruba todas as sessões do usuário.
- **Nome opcional:** vazio quando não informado. Uma rota de perfil futura deixa mudar.
- **Emails:** Resend. Sem `RESEND_API_KEY`, a API só loga o email com o link (dev). Em dev o remetente é `onboarding@resend.dev`, que só entrega no email da conta Resend; produção precisa de domínio verificado.
- **Páginas do front:** os links dos emails voltam para o front pela `callbackURL` (ou `redirectTo`) que ele manda: `/home` (confirmação de email e magic link, já com a sessão), `/auth/reset-password` (recebe `?token=`) e `/auth/login` (recebe `?error=` quando um magic link falha, e mostra o erro ali mesmo). A origem precisa estar em `WEB_URL`.
- **Tela de login (`/auth/login`):** email e senha por padrão; um botão troca para magic link (só o email) e, depois do envio, a tela pede para conferir o email, com reenvio liberado a cada 30 s. Tem link para o cadastro.
- **Tela de cadastro (`/auth/register`):** nome (opcional), email e senha (8 a 128 caracteres, os limites da API). Depois do envio, a tela pede para confirmar o email, com reenvio; o link de confirmação entra e leva para `/home`. Como a API responde igual para email já cadastrado, a tela também não diferencia.
- **Formulários:** React Hook Form com os schemas Zod do `contracts` (`VSignInRequestSchema`, `VMagicLinkRequestSchema`, `VSignUpRequestSchema`). Erro de validação aparece embaixo do campo; erro da API (inclusive o `?error=` de um magic link que falhou) aparece num toast.
- As duas telas ficam sob a rota `/auth`, que monta o layout com o carrossel uma vez só. Quem já tem sessão é mandado para `/home`, menos o convidado, que pode entrar ou criar conta. O front usa o client do Better Auth (`web/src/lib/auth-client.ts`).
- **Depois do login:** senha, magic link e confirmação de email levam para `/home` (`VAfterSignInPath`). `/home` exige uma conta: sem sessão, ou como convidado, manda para `/auth/login`.

### Documentos

Rotas em `/documents` (tag `Documents` no Scalar), todas com sessão (criar e listar exigem conta): criar (`POST`), listar (`GET`, paginado, por `updatedAt` desc; `scope=owned` para os meus e `scope=shared` para os que me convidaram), ver (`GET /:documentId`, mínimo `viewer`), renomear (`PATCH /:documentId`, mínimo `editor`) e apagar (`DELETE /:documentId`, só o dono, definitivo). O título é opcional (até 200 caracteres); vazio aparece como "Sem título".

- **`/home`:** abas "Meus documentos" e "Compartilhados comigo" (na URL, `?scope=shared`), com título, quando foi editado, menu de ações, estado vazio e paginação. Nos meus: renomear em diálogo e apagar com confirmação. Nos compartilhados: o dono, o meu papel, renomear (`editor`) e "Sair do documento" com confirmação. "Novo documento" cria um documento vazio e abre.
- **`/docs/$documentId`:** título editável no lugar (salva ao sair do campo ou com Enter) para `editor` ou acima, "Compartilhar" e "Apagar" para o dono, o meu papel e o editor do conteúdo. O header mostra os avatares de quem está no documento. Sem acesso, mostra "Documento não encontrado". Uma recarga em segundo plano que falha por outro motivo (API fora do ar) mantém o documento na tela, para não tirar o editor com texto não salvo.
- **Conteúdo (provisório, até a colaboração):** `GET /documents/:documentId/content` (mínimo `viewer`) e `PUT` (mínimo `editor`, corpo até 1 MiB) leem e substituem o conteúdo inteiro, o JSON do Tiptap, na tabela `document_contents`. Salvar também atualiza o `updatedAt` do documento. Quem salva por último ganha: não há edição simultânea nesta etapa.
- **Editor:** Tiptap com os blocos da decisão #6 e os atalhos de Markdown do `StarterKit`. Para `editor` ou acima, uma barra fixa no topo (desfazer, refazer, negrito, itálico, código, H1 a H3, listas e bloco de código, cada botão com o atalho numa dica) mostra também o estado: "Alterações não salvas", "Salvando…", "Salvo" ou "Não foi possível salvar" com "Tentar de novo". O conteúdo é salvo sozinho 1,5 s depois da última alteração, ou na hora com Ctrl/⌘+S; uma gravação por vez, e fechar a aba com alteração pendente pede confirmação. Para `commenter` e `viewer` o conteúdo é só leitura, sem barra.
- O front chama as rotas da API com `FApiRequest` (`web/src/lib/api-client.ts`), que manda o cookie, valida a resposta com o schema do `contracts` e lança `CApiError` com o `code` do erro. Os dados passam pelo TanStack Query (`web/src/features/documents/document-queries.ts`).

### Compartilhamento

Rotas da tag `Sharing` no Scalar. Só o dono compartilha; papéis concedidos: `editor`, `commenter` e `viewer`, nunca `owner`.

- **Membros** (`/documents/:documentId/members`): listar, convidar por email (`POST`, que troca o papel se a pessoa já é membro), mudar o papel e remover. Um membro pode remover a si mesmo (sair).
- **Convite só para conta existente:** email sem conta responde `404 UserNotFound`, e o dono manda um link. Nenhum email é enviado.
- **Links** (`/documents/:documentId/share-links`): criar com papel e validade opcional (1 a 365 dias), listar os ativos e revogar. O token (32 bytes aleatórios) aparece uma vez, na resposta da criação; o banco guarda só o SHA-256, e o log da API esconde o `?link=`.
- **Entrar por link:** `/docs/<id>?link=<token>`. O front repassa o `link` nas chamadas do documento. Sem sessão, entra como convidado e vê uma faixa com o nome e "Criar conta".
- **"Compartilhados comigo" = convites:** abrir um documento por link não o coloca na lista.
- **Tela:** o diálogo "Compartilhar", na página do documento, convida, troca papéis, remove, cria e revoga links. A URL de um link novo some quando o diálogo fecha.
- **Aviso de mudança:** toda mudança de membro, revogação de link e exclusão do documento chama `FNotifyPermissionChanged` (`server/api/src/documents/permission-events.ts`). Revalida as conexões locais e publica `perm:<docId>` no Redis.

### Papel global do usuário

Diferente dos papéis por documento, todo usuário tem um `role` global: `user` (padrão, todo cadastro nasce assim) ou `admin`. O cliente não consegue escolher o `role`. O primeiro admin é promovido direto no banco; os outros, por um admin na tela de usuários. O papel é lido do banco a cada requisição, então uma mudança vale na hora.

### Administração de usuários

Rotas em `/admin/users` (tag `Users` no Scalar), todas só para admin: o plugin inteiro roda `FRequireSession` e `FRequireAdmin` (`403 Forbidden` para os demais, inclusive convidados).

- **Usuários:** listar (`GET`, paginado, mais novos primeiro; `search` em nome e email, `type=account` ou `type=guest`), ver (`GET /:userId`, com o número de documentos de que é dono), mudar nome e papel (`PATCH`) e apagar (`DELETE`). O email é só leitura. Não há criação: cada pessoa faz o próprio cadastro.
- **Sessões:** listar as ativas (`GET /:userId/sessions`, sem o token), revogar uma (`DELETE /:userId/sessions/:sessionId`) ou todas (`DELETE /:userId/sessions`). Revogar derruba o acesso na hora, mas não impede um novo login.
- **Limites:** um admin não muda o próprio papel, não apaga a si mesmo e não revoga a sessão que está usando ("revogar todas" em si mesmo mantém a atual). Um convidado não pode ser editado, só apagado ou ter as sessões revogadas. Esses casos respondem `409 Conflict`. Mudar usuário e apagar travam as linhas dos admins, para dois admins não se rebaixarem ao mesmo tempo e deixarem o sistema sem nenhum.
- **Apagar é definitivo** e leva junto as sessões e todos os documentos de que a pessoa é dona, inclusive os compartilhados. Chama `FNotifyPermissionChanged` para esses documentos e para os que foram compartilhados com ela.
- **Telas:** `/admin/users` (abas Contas e Convidados, busca e página na URL) e `/admin/users/$userId` (nome, papel, sessões e exclusão, que mostra quantos documentos somem e pede o email digitado). O link "Usuários" só aparece no `AppHeader` de um admin; quem não é admin e abre a URL vai para `/home`.

### Papéis


| Papel     | Ler | Comentar | Editar | Compartilhar | Apagar |
| --------- | --- | -------- | ------ | ------------ | ------ |
| owner     | sim | sim      | sim    | sim          | sim    |
| editor    | sim | sim      | sim    | não          | não    |
| commenter | sim | sim      | não    | não          | não    |
| viewer    | sim | não      | não    | não          | não    |


### Resolução do papel efetivo

Vale o maior papel que se aplicar:

1. Dono do documento.
2. Permissão explícita do usuário (`document_members`).
3. Papel do link usado para entrar (`share_links`, token aleatório na URL, pode ser revogado ou expirar).
4. Nenhum: conexão recusada.

### Onde a regra é aplicada

- API: o `preHandler` `FRequireDocumentRole(<papel mínimo>)` (`server/api/src/documents/document-access.ts`) roda depois do `FRequireSession`, resolve o papel com `FResolveDocumentRole` (dono, membro e link numa consulta só; o token vem de `?link=`) e cada rota declara o mínimo exigido. Nenhum handler checa `owner_id` por conta própria. Quem não tem papel nenhum recebe `404 DocumentNotFound`, para não revelar que o documento existe; quem tem papel abaixo do mínimo recebe `403 Forbidden`.
- Colaboração: o papel é resolvido no upgrade HTTP do WebSocket (`server/api/src/collab/collab-upgrade.ts`) e é revalidado enquanto a conexão estiver aberta. O upgrade não passa pelas rotas nem pelos `preHandler`s do Fastify, então origem, sessão e papel são checados ali. **A partir da #10:** updates vindos de `viewer` ou `commenter` são descartados no servidor e a conexão recebe um aviso. Se a permissão for revogada, a API publica `perm:<docId>` no Redis e o servidor de colaboração derruba ou rebaixa as conexões afetadas.

## Colaboração em tempo real

**O que já existe (#3 e #9):** o WebSocket por documento, as salas em memória sincronizadas pelo Redis, as permissões ao vivo, quem está online, o heartbeat e a reconexão, descritos em "Conexão e presença". O texto continua por REST. As seções seguintes descrevem o desenho completo, que chega com Yjs (#10) e presença no editor (#11).

### Conexão e presença

O servidor fica em `server/api/src/collab/`, no mesmo servidor HTTP da API, sobre a lib `ws`; o cliente, em `web/src/features/collab/`, sobre o `WebSocket` do navegador.

- **Upgrade:** `GET /collab/:documentId?link=<token opcional>`, com o cookie de sessão. As checagens rodam nesta ordem, e a recusa é uma resposta HTTP sem corpo, antes do handshake:

| Resposta | Quando |
| -------- | ------ |
| `404` | Outro caminho, ou `documentId` que não é uuid |
| `403` | `Origin` ausente ou diferente da origem de `WEB_URL`. O CORS não protege WebSocket: sem isso, outro site abriria o socket com o cookie da vítima |
| `401` | Sem sessão (a anônima vale) |
| `403` | Sem papel no documento, igual para documento que não existe |
| `400`, `405` | Handshake de WebSocket malformado (resposta da lib `ws`) |
| `500`, `503` | Erro inesperado; instância encerrando |

- **Mensagens:** frame de texto é JSON de controle, validado com `VCollabServerMessageSchema` (`contracts`); frame binário fica reservado para o Yjs. O servidor manda `{ type: 'presence', users: [{ userId, name, isAnonymous }] }`, sempre com a lista completa, e `{ type: 'heartbeat' }`. O cliente não manda nada: o que chegar é ignorado, e acima de 64 KiB a conexão fecha (`1009`).
- **Presença:** nome e id vêm da sessão, nunca do cliente, e o email não é enviado. Todo papel aparece, inclusive convidado. Uma pessoa com várias abas aparece uma vez e só sai ao fechar a última. A lista reúne todas as instâncias.
- **Heartbeat:** a cada 25 s, o servidor manda um `ping` do protocolo e a mensagem `heartbeat` (o JavaScript do navegador não enxerga o `ping`). Quem não respondeu ao `ping` anterior é desconectado.
- **Reconexão:** o cliente espera 1 s, 2 s, 4 s… até 30 s, com metade da espera aleatória, e tenta na hora quando o navegador volta a ficar online. Sem nenhuma mensagem por 60 s, considera a conexão morta. O navegador esconde o motivo de uma recusa, então, quando uma tentativa falha sem abrir, o cliente consulta `GET /documents/:documentId`: sem acesso, para de tentar e a página mostra o estado de erro; qualquer outra falha, continua tentando.
- **Encerramento:** no `preClose` do Fastify, a API fecha as conexões com `1001` e corta em 5 s quem não responder. No `onClose` seria tarde: ele só roda depois que o servidor HTTP fecha, e um socket aberto impede isso.
- **Tela:** avatares no header do documento, a própria pessoa primeiro ("Você"), até 5 (2 em telas estreitas) e "+N", com o nome numa dica. Enquanto o socket está caído os avatares somem, porque a lista antiga poderia mostrar quem já saiu; a edição e o salvamento por REST continuam.
- **Permissões ao vivo:** ao entrar e ao mudar o papel, o cliente recebe `{ type: 'role', role }` e atualiza a edição. Cada aviso em `perm:<id>` faz a API consultar o papel efetivo de cada conexão, incluindo o link original. A cada 60 s a API revalida sessão e papel mesmo sem aviso. Se o banco falhar, tenta de novo no próximo ciclo. Sessão inválida ou perda de acesso fecha com `4403`, remove o editor e impede a reconexão.

### Desenho completo

Cada documento é uma sala no servidor de colaboração, que guarda um `Y.Doc` em memória enquanto houver alguém conectado. O transporte é WebSocket binário com o protocolo do y-protocols: mensagens `sync` (conteúdo) e `awareness` (presença).

### Entrar num documento

1. O cliente abre `wss://api.nathanmota.dev/collab/:docId?link=<token opcional>` com o cookie de sessão.
2. No upgrade, o servidor valida a origem e a sessão e resolve o papel. Sem papel, responde 403 e não abre o socket.
3. Se a sala não existe nesta instância, carrega o documento (snapshot + updates posteriores) e assina o canal Redis do documento.
4. Sync step 1: o cliente manda seu state vector; o servidor responde com o que falta (sync step 2) e pede o que o cliente tem de novo.
5. A partir daí, cada edição local vira um update binário de poucos bytes.

### Uma edição

1. O cliente aplica a edição localmente na hora (otimista) e envia o update.
2. O servidor verifica o papel da conexão; se não for editor, descarta.
3. Aplica no `Y.Doc` da sala, repassa aos outros sockets locais e publica no Redis para as outras instâncias.
4. Enfileira o update no buffer de persistência do documento.

Como o CRDT é comutativo e idempotente, a ordem de chegada não importa e reenviar um update não duplica nada. É isso que permite reconectar e só reenviar o que faltou.

### Presença (awareness)

- Cursor, seleção, nome e cor de cada conexão. Efêmero: passa pelo Redis, nunca vai para o banco.
- Expira sozinho se o cliente para de mandar sinal por 30 s.

### Ciclo de vida da sala

- Último cliente saiu: o servidor força a gravação do buffer, espera 30 s e descarrega o `Y.Doc` da memória.
- Heartbeat: ping do servidor a cada 25 s, para o Heroku e proxies não derrubarem conexões paradas e para detectar clientes mortos.

## Persistência e modelo de dados

O documento fica em dois lugares: as edições recentes num log no Postgres, gravado em lote a cada 500 ms, e o arquivo compactado (snapshot) no Cloudflare R2. O Redis nunca guarda o documento: só repassa mensagens entre instâncias.

### Gravação

- Cada instância junta os updates que recebeu dos próprios clientes num buffer por documento e grava em lote a cada 500 ms (ou 50 updates), já mesclados com `Y.mergeUpdates`.
- Updates que chegam de outra instância pelo Redis não são gravados: quem recebeu do cliente é quem grava. Assim não há coordenação entre instâncias.
- Se uma instância cair, perde no máximo os últimos 500 ms. O cliente ainda tem essas edições e, ao reconectar em outra instância, o sync step as reenvia. Só há perda real se a instância e o navegador caírem juntos nessa janela. Aceitável no MVP; documentar no README.

### Leitura e compactação

- Carregar = baixar do R2 o snapshot mais recente (chave em `doc_snapshots`) e aplicar os updates do Postgres com `seq` maior que o dele.
- Um job do BullMQ compacta quando há mais de 500 updates soltos ou a sala esvazia: aplica tudo, sobe o snapshot para o R2 em `docs/<id>/snapshots/<upto_seq>.bin`, registra a chave no Postgres e só então apaga os updates cobertos. Se o upload falhar, nada é apagado e o job tenta de novo.
- O job usa lock por documento no Redis para não rodar duas vezes em paralelo.
- Os lotes não vão direto para o R2 porque object storage não tem append: cada gravação seria um objeto novo, com dezenas de ms de latência e custo por operação. Um documento ativo com lotes de 500 ms faria cerca de 7.200 escritas por hora.

### Histórico de versões

- Snapshots marcados como versão, guardados no R2 como os outros: automáticos a cada 10 min de edição ativa e manuais ("salvar versão").
- Restaurar = calcular o diff entre a versão e o estado atual e aplicá-lo como uma nova edição. Os clientes conectados recebem a restauração em tempo real, sem reiniciar o documento.

### Tabelas principais


| Tabela                 | Campos principais                                                              | Observação                                              |
| ---------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------- |
| `documents`            | id, owner\_id, title, created\_at, updated\_at                                  | Título fica fora do CRDT para listar sem carregar o doc |
| `document_members`     | document\_id, user\_id, role, created\_at                                      | Permissão explícita                                     |
| `share_links`          | id, document\_id, token\_hash, role, created\_by, expires\_at, revoked\_at, created\_at | Guarda só o hash do token                               |
| `document_contents`    | document\_id, content (jsonb), updated\_at                                     | Provisória: o JSON do Tiptap, salvo por REST até a colaboração. Na etapa do tempo real vira `Y.Doc` com `prosemirrorJSONToYDoc` e sai |
| `doc_updates`          | document\_id, seq (bigserial), update (bytea), created\_at                     | Log que só recebe inserções                             |
| `doc_snapshots`        | document\_id, upto\_seq, r2\_key, size\_bytes, is\_version, label, created\_at | Metadados; o conteúdo fica no R2                        |
| `doc_chunks`           | document\_id, block\_id, content, embedding (vector), content\_hash            | Base da IA                                              |
| `user`                 | id (uuid), name, email, email\_verified, image, role (`user` \| `admin`), is\_anonymous, created\_at, updated\_at | Tabela do Better Auth; `name` vazio = sem nome; `is_anonymous` = convidado |
| `session`              | id, user\_id, token, expires\_at, ip\_address, user\_agent                     | Tabela do Better Auth                                   |
| `account`              | id, user\_id, provider\_id, account\_id, password, ...                         | Tabela do Better Auth; a senha (scrypt) fica aqui, com `provider_id = credential` |
| `verification`         | id, identifier, value, expires\_at                                             | Tokens de uso único: confirmação de email, magic link e reset de senha |


## Escala horizontal

Qualquer instância pode atender qualquer documento. Cada API usa `REDIS_URL` (obrigatória), com conexões separadas de publicação e assinatura. Os canais atuais são `doc:<id>:presence` e `perm:<id>`. Os canais `doc:<id>:sync` e `doc:<id>:awareness` chegam com Yjs e cursores.

Cada instância ignora o próprio UUID. Ao abrir uma sala ou reconectar, assina, anuncia a lista local e solicita as demais. Repete o anúncio a cada mudança e a cada 25 s. A última saída anuncia lista vazia e cancela a assinatura. Listas remotas sem anúncio por 60 s expiram. Sem Redis, REST e salas locais continuam funcionando.

- Uma instância assina o canal quando abre a sala e cancela quando a descarrega. O Redis só entrega mensagens a quem tem clientes naquele documento.
- Cada mensagem publicada leva o id da instância de origem, para ela ignorar o próprio eco.
- Uma instância que acabou de abrir a sala pode ter perdido mensagens publicadas enquanto carregava do banco. Como o CRDT é idempotente, ela assina o canal antes de carregar e aplica tudo que chegar nesse meio-tempo.
- O AI Service e o worker não guardam estado e escalam separados da API.

**Alternativa considerada:** rotear cada documento sempre para a mesma instância (consistent hashing no load balancer). Elimina o pub/sub e simplifica a persistência, mas exige um balanceador que roteie por documento e cria pontos quentes quando um documento fica muito popular. Pub/sub fica no MVP por funcionar atrás de qualquer load balancer, inclusive o do Heroku.

### Como provar que escala

- Docker Compose com 2 instâncias da API atrás de um Nginx com round-robin.
- Teste de carga com k6 (suporta WebSocket): N clientes no mesmo documento espalhados entre as instâncias, medindo a latência de propagação e verificando que todos terminam com o mesmo conteúdo.
- Teste de falha: derrubar uma instância no meio da carga e confirmar que os clientes reconectam na outra sem perder conteúdo.

## IA no MVP

Um recurso: perguntar sobre os documentos a que o usuário tem acesso e receber uma resposta que cita os blocos de origem, com link que leva até o trecho.

### Indexação

1. Cada bloco do Tiptap (parágrafo, título, item de lista) recebe um `block_id` estável, guardado como atributo no próprio documento.
2. Depois de uma edição, o servidor de colaboração agenda um job `reindex:<docId>` no BullMQ com atraso de 10 s. Um novo agendamento substitui o anterior, então o documento só é reindexado depois que a pessoa para de digitar.
3. O AI Service consome essa fila: carrega o documento, extrai os blocos, calcula o hash do texto de cada um e só gera embedding dos blocos cujo hash mudou. Blocos removidos são apagados de `doc_chunks`.
4. Blocos muito curtos são agrupados com o vizinho até um tamanho mínimo, para o embedding ter contexto.

### Pergunta

1. `POST /ai/ask` com a pergunta. A API valida a sessão (convidado não usa IA) e repassa ao AI Service a pergunta e a lista de documentos que o usuário pode ler.
2. Gera o embedding da pergunta e busca os 8 blocos mais próximos no pgvector, **filtrando pelos documentos que o usuário pode ler**. O filtro fica na query SQL, não depois dela.
3. Monta o prompt com os blocos numerados e pede ao modelo uma resposta que cite os números.
4. Responde em streaming (SSE). As citações viram links `/doc/:id#block-:blockId`.

### Limites

- Cota por usuário no Redis (ex.: 20 perguntas por dia), porque cada chamada custa dinheiro.
- O provedor de LLM e de embeddings fica atrás de uma interface (AI SDK), para dar para trocar.

**v2 (fora do MVP):** agente como participante do documento, conectado como cliente Yjs, com cursor próprio e edições que as pessoas veem acontecer.

### Observabilidade (OpenTelemetry)

Implementada na API com envio via OTLP/HTTP Protobuf para a stack Grafana LGTM (`grafana/otel-lgtm` no `docker-compose.yml`, porta `3001`, via `pnpm obs:up`). Guia completo e consultas em `docs/observabilidade.md`.

- **Traces:** span `SERVER` por requisição HTTP (com rotas `/api/auth/*` normalizadas; `/health` e `/docs` fora do Tempo), spans filhos de auth/permissão e operações de domínio, span `collab.upgrade` por tentativa de conexão WebSocket, spans `CLIENT` por query SQL via `diagnostics_channel` do `postgres.js` (apenas placeholders `$1`) e spans de saída HTTP (`undici`/Resend). Futuramente: jobs do BullMQ e o span da gravação em lote na colaboração.
- **Métricas:** `http_server_request_duration_seconds`, `http_server_active_requests`, `db_client_operation_duration_seconds`, conexões WebSocket abertas, salas ativas, runtime Node.js e contadores de negócio sem IDs como labels. Futuramente: updates/s e fila do BullMQ.
- **Logs:** Pino estruturado (stdout + OTLP -> Loki) com `trace_id` e `span_id` em todas as linhas da requisição e redação de `?link=`, `?token=` e `/api/auth/reset-password/:token`.

## Fases

Cada fase tem uma issue no GitHub que serve de plano de implementação; cada uma depende da anterior. Depois do conteúdo por REST, a colaboração foi dividida em quatro: WebSocket puro (#3), Redis (#9), Yjs (#10) e presença no editor (#11).

| Fase | Escopo | Issue | Status |
| ---- | ------ | ----- | ------ |
| Login | Email e senha, magic link, confirmação, reset, telas de auth | — | Concluída |
| Documentos | CRUD com papel `owner` e resolvedor de papel | #1 | Concluída |
| Compartilhamento | Membros, links, convidado anônimo e resolução completa do papel | #2 | Concluída |
| Conteúdo por REST | Editor Tiptap com barra fixa e conteúdo salvo por `GET`/`PUT` (`document_contents`), sem tempo real | — | Concluída |
| Observabilidade (API) | OpenTelemetry (traces, logs correlacionados e métricas) + Grafana LGTM (`otel-lgtm`) em todas as rotas da API | — | Concluída |
| Usuários | Área do admin: listar, editar, apagar usuários e revogar sessões | — | Concluída |
| WebSocket puro | `/collab/:documentId` com `ws`, salas em memória, quem está online, heartbeat e reconexão; o texto continua por REST | #3 | Concluída |
| Quality gate e performance (CI) | Coverage (Vitest), Biome, duplicação, tamanho de arquivo e função e microbenchmarks por camada; baseline promovido na main e comentário único no PR | — | Concluída |
| Redis | Pub/sub entre instâncias e permissões ao vivo (`perm:<docId>`) | #9 | Concluída |
| Yjs | Edição simultânea e log de updates no Postgres; migra `document_contents` para Yjs | #10 | Depois da #9 |
| Presença no editor | Cursores, seleções, estado da conexão e rate limit por conexão | #11 | Depois da #10 |
| Snapshots e versões | R2, compactação (BullMQ/worker) e histórico de versões | — | Depois da colaboração |
| IA | Indexação, `POST /ai/ask` com citações | — | Depois |

## Decisões

Cada decisão em aberto tem uma recomendação, para ser confirmada ou contestada antes da fase que depende dela. Ao decidir, mude o status e registre o motivo.


| #   | Decisão                          | Opções                                                                    | Status e escolha                                                                                                              |
| --- | -------------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 1   | Servidor de colaboração          | Próprio (`ws` + y-protocols) ou Hocuspocus                                | Decidido: próprio, é o coração do projeto. O cliente também é próprio, sobre o `WebSocket` do navegador, com y-protocols a partir da #10; o `y-websocket` não entende as nossas mensagens JSON de controle |
| 2   | Workspaces                       | Workspaces com membros, ou só "meus documentos" + "compartilhados comigo" | Decidido: sem workspaces. Acesso só por documento (dono, convite ou link); a complexidade de membros por workspace não compensa no MVP |
| 3   | Sincronização entre instâncias   | Redis pub/sub, Redis Streams ou roteamento por documento                  | Decidido: pub/sub, o CRDT tolera mensagem perdida porque o próximo sync corrige |
| 4   | Janela de gravação               | Gravar cada update na hora ou em lote de 500 ms                           | Decidido: lote de 500 ms (ou 50 updates), com a janela de perda documentada no README |
| 5   | Convidado com link de edição     | Pode editar ou só ler                                                     | Decidido: pode editar, como no Google Docs, com rate limit por conexão (mais restrito para anônimo) |
| 6   | Escopo do editor                 | Rich text completo ou blocos básicos                                      | Decidido: parágrafo, títulos (H1 a H3), listas, código e negrito/itálico; sem tabelas, imagens, links e citações no MVP |
| 7   | Provedor de embeddings e LLM     | OpenAI, Anthropic, Voyage ou modelo local                                 | Em aberto. Decidir pelo custo; o AI SDK deixa trocar depois                                                                   |
| 8   | Linguagem do AI Service          | Node (Fastify + AI SDK) ou Python                                         | Em aberto. Este spec assume Node; o `README.md` e o `pnpm-workspace.yaml` ainda falam em Python em `server/ai`                |
| 9   | Divisão em serviços              | Monólito modular ou microsserviços                                        | Decidido: auth, documentos e colaboração na API central; só a IA é um serviço separado                                        |
| 10  | Onde fica o arquivo do documento | Postgres (bytea) ou R2                                                    | Decidido: snapshots e versões no R2; log de updates recentes no Postgres                                                      |
| 11  | Auth no API Gateway              | Gateway gerenciado (AWS API Gateway, Kong) ou hook na API                 | Decidido: hook do Fastify na API. O Heroku não tem gateway gerenciado, e um gateway não conhece a permissão de cada documento |
| 12  | Métodos de login                 | Email e senha, magic link, OAuth                                          | Decidido: email e senha (com confirmação obrigatória e reset) e magic link, com emails pelo Resend. OAuth fica fora do MVP |
| 13  | Papel global do usuário          | Só papéis por documento, ou também `user`/`admin`                         | Decidido: `role` `user`/`admin` no usuário, para um admin ver e revogar sessões na fase de usuários |
| 14  | Rate limit do login              | Memória, banco ou Redis                                                   | Em aberto. O padrão do Better Auth guarda na memória de cada instância, o que não vale atrás do load balancer. Redis já está disponível no Compose desde a #9. A migração do limite segue pendente |
| 15  | Convite para email sem conta     | Só contas existentes, ou convite pendente + email                         | Decidido: só contas existentes (`404 UserNotFound`); para quem não tem conta, o dono manda um link. Aceito que o dono descubra se um email tem conta |
| 16  | Exibição do link de compartilhamento | Token só com hash (mostrado uma vez) ou cifrado (sempre copiável)     | Decidido: só o hash. A URL aparece uma vez, ao criar; quem perder cria outro link |
| 17  | Administração de usuários        | Plugin `admin` do Better Auth ou rotas próprias                           | Decidido: rotas próprias, usando o adapter do Better Auth para as sessões. O plugin expõe também banir, trocar senha e entrar como outro usuário, devolve o token das sessões e pede colunas novas |
| 18  | Documentos de um usuário apagado | Apagar junto, bloquear a exclusão ou transferir                           | Decidido: apagar junto, com aviso do número de documentos e confirmação pelo email |
| 19  | Quality gate no CI               | Piso absoluto de coverage ou só não-regressão; baseline fixo, promovido pelo bot ou medido no base a cada PR | Decidido: só não-regressão contra um baseline commitado (`tools/quality-gate/quality-baseline.json`), lido do commit base do PR. Duas camadas: backend (`server/api/src`) e frontend (`web/src`). Coverage pelo Vitest, lint pelo Biome (zero problemas), duplicação pelo jscpd; arquivos acima de 350 linhas e funções acima de 100 que já estão no baseline podem ficar se não crescerem, novos falham. Depois de cada merge na main, o `github-actions[bot]` mede de novo e commita o baseline quando algo melhorou sem nada piorar. Performance compara base e head no mesmo runner, sem baseline commitado, e falha com perda acima de 20% de throughput |
