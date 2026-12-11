# Design: telas de login e cadastro

Como as telas `/auth/login` e `/auth/register` são montadas, por quê, e o que manter ao mexer nelas. Os tokens do design system estão resumidos no `SPEC.md` (seção "Design system"); aqui fica o detalhe das telas.

## Princípios

- **O formulário é o foco.** Coluna da esquerda limpa, sem fundo decorado, com uma ação principal por tela.
- **O painel mostra o produto, não fala dele.** Em vez de uma imagem, demos que dá para usar: arrastar o cursor, reordenar blocos, soltar um documento na IA.
- **Um único acento.** O `primary` é monocromático (preto no claro, branco no escuro). A cor `brand` (índigo) só aparece em destaques: palavra-chave dos títulos, links, foco e ícones de estado.
- **Nada some sem aviso.** Todo envio tem estado de carregando, erro em português e um próximo passo claro.

## Layout

```
┌─────────────────────────────┬─────────────────────────────┐
│ Logo                        │                             │
│                             │      demo interativa        │
│        Título               │                             │
│        Subtítulo            │                             │
│        Formulário           │  01 / 03 · RÓTULO           │
│        ── ou ──             │  Título com destaque        │
│        Ação alternativa     │  Descrição                  │
│        Link para a outra    │  ‹  ━━ ·  ·  ›              │
└─────────────────────────────┴─────────────────────────────┘
        formulário                carrossel (só em lg+)
```

- Grade de duas colunas iguais a partir de `lg` (1024 px), com uma borda entre elas. Abaixo disso, só o formulário.
- O formulário tem largura máxima de `max-w-sm` (384 px) e fica centralizado na vertical.
- O layout é a rota-pai `/auth` (`src/routes/auth/route.tsx`, usando `AuthLayout`). Por isso o carrossel não reinicia quando a pessoa vai do login para o cadastro.
- Sem botão de tema e sem rodapé nessas telas: o tema segue o sistema ou a última escolha feita na home.

## Tipografia

| Uso                                      | Fonte                                          | Tamanho                         |
| ---------------------------------------- | ---------------------------------------------- | ------------------------------- |
| Título do formulário                     | Bricolage Grotesque (`font-heading`), semibold | `text-3xl`                      |
| Título do slide                          | Bricolage Grotesque, semibold, `leading-[1.1]` | `text-4xl`, `xl:text-[2.75rem]` |
| Rótulo do slide (`01 / 03 · TEMPO REAL`) | mono, maiúsculas, `tracking-[0.2em]`           | 11 px                           |
| Texto, campos, botões                    | Geist                                          | `text-sm`                       |
| Descrição do slide                       | Geist, `text-muted-foreground`                 | 15 px                           |

**Destaque:** em cada título de slide, as palavras principais usam o componente `Highlight` (`src/components/highlight.tsx`): cor `brand` e um sublinhado desenhado à mão, que se desenha (0,9 s) quando o slide aparece. Use uma vez por título, em duas a três palavras.

## Cores

| Token                        | Onde aparece                                                                                                                     |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `primary`                    | Botão principal ("Entrar", "Criar conta", "Enviar link de acesso")                                                               |
| `brand`                      | Destaque dos títulos, link "Criar conta"/"Entrar", anel de foco, barra de progresso do carrossel, ícone da tela de email enviado |
| `presence-1` a `presence-6`  | Cursores e avatares das demos (Ana, Coelho Anônimo, Rafa, Você)                                                                  |
| `destructive`                | Erros de campo e alertas de erro                                                                                                 |
| `muted` / `muted-foreground` | Subtítulos, descrições, fundo do painel                                                                                          |

O painel do carrossel usa `bg-muted/50` (no escuro, `bg-card/40`), dois brilhos desfocados (`brand` e `presence-5`) e uma grade de linhas que some em direção ao centro.

## Componentes

Todos do shadcn (`src/components/ui`), sem estilo novo por cima além de altura:

- `Field`, `FieldLabel`, `FieldError`, `FieldDescription`, `FieldSeparator` ("ou").
- `Input` com `h-9`; senha com `PasswordInput` (`InputGroup` com botão de mostrar/esconder).
- `Button` `size="lg"` em largura total: `default` para a ação principal, `outline` para a alternativa, `ghost` para voltar.
- `Alert variant="destructive"` para erro de envio; `Spinner` dentro do botão enquanto envia.
- `sonner` (toast) para o resultado do reenvio de email.

## Estados

### Login (`/auth/login`)

| Estado                  | Título            | Conteúdo                                                                   |
| ----------------------- | ----------------- | -------------------------------------------------------------------------- |
| Senha (padrão)          | Entrar no Cowrite | Email, senha, "Entrar"; abaixo, "Entrar com link por email"                |
| Magic link              | Entrar no Cowrite | Só email, "Enviar link de acesso"; abaixo, "Entrar com email e senha"      |
| Link enviado            | Confira seu email | Email destacado, validade (5 min, uso único), reenviar, "Usar outro email" |
| Link falhou (`?error=`) | Entrar no Cowrite | Abre no modo magic link com um alerta explicando (expirado ou já usado)    |

O email digitado passa de um modo para o outro. No fim da tela: "Ainda não tem conta? **Criar conta**".

### Cadastro (`/auth/register`)

| Estado       | Título             | Conteúdo                                                                            |
| ------------ | ------------------ | ----------------------------------------------------------------------------------- |
| Formulário   | Criar sua conta    | Nome (opcional), email, senha (com a dica "Pelo menos 8 caracteres"), "Criar conta" |
| Conta criada | Confirme seu email | Email destacado, reenviar confirmação, "Voltar para o login"                        |

No fim: "Já tem uma conta? **Entrar**". Email já cadastrado mostra o mesmo "Confirme seu email": a API responde igual, para não revelar quem tem conta.

### Tela de email enviado (`CheckEmail`)

Ícone de email num círculo `brand/10`, título, texto com o email em `text-foreground`. O botão de reenviar fica travado por 30 s, com contagem regressiva ("Reenviar em 12s").

## Mensagens

Validação no cliente, com os schemas Zod que a API também usa (`@cowrite/contracts`), mostrada embaixo do campo ao enviar:

| Campo                           | Mensagem                                                       |
| ------------------------------- | -------------------------------------------------------------- |
| Email inválido                  | Informe um email válido                                        |
| Senha vazia (login)             | Informe sua senha                                              |
| Senha curta / longa (cadastro)  | A senha precisa ter pelo menos 8 caracteres / pode ter até 128 |
| Nome com mais de 100 caracteres | Use até 100 caracteres                                         |

Erros da API (`src/features/auth/auth-error.ts`):

| Status    | Login                                                                     | Cadastro                                                     |
| --------- | ------------------------------------------------------------------------- | ------------------------------------------------------------ |
| 401       | Email ou senha incorretos.                                                | —                                                            |
| 403       | Seu email ainda não foi confirmado. Enviamos um novo link de confirmação. | —                                                            |
| 400 / 422 | —                                                                         | Confira os dados: a senha precisa ter de 8 a 128 caracteres. |
| 429       | Muitas tentativas seguidas. Espere um pouco e tente de novo.              | igual                                                        |
| outro     | Não foi possível entrar agora. Tente de novo em instantes.                | Não foi possível criar a conta agora. …                      |

Tom: segunda pessoa, frases curtas, dizendo o que fazer a seguir.

## Carrossel

Arquivo: `src/features/auth/showcase/login-showcase.tsx`. As demos ficam em `src/components/product-demos/`, porque a landing (`/`) também usa.

| Slide | Rótulo     | Título                                           | Demo                                                                           |
| ----- | ---------- | ------------------------------------------------ | ------------------------------------------------------------------------------ |
| 1     | Tempo real | Escreva junto, **ao mesmo tempo**                | Documento com cursores que se mexem; o cursor "Você" se arrasta                |
| 2     | Blocos     | Ideias que mudam de lugar **num arrasto**        | Lista de blocos reordenável pela alça                                          |
| 3     | IA         | Pergunte aos seus docs, receba a **fonte certa** | Arrastar um documento para a caixa da IA; a resposta é digitada e cita o bloco |

Comportamento:

- Avança sozinho a cada **7 s** (`VSlideMs`), em loop.
- **Pausa** com o ponteiro sobre o painel ou com foco de teclado dentro dele. Foco de clique não pausa, senão o carrossel ficaria parado depois de um arrasto. Ao sair, o slide recomeça a contagem.
- O arrasto do próprio carrossel fica desligado (`watchDrag: false`) para não disputar com o dnd-kit das demos. Troca de slide pelas setas ou pelos pontos.
- O ponto ativo vira uma barra com o progresso até o próximo slide (pausa junto).
- O texto do slide entra com fade e um leve deslize; o sublinhado do destaque se desenha em seguida.

Cuidados técnicos:

- O `DragOverlay` do dnd-kit é renderizado num portal no `body`. Dentro do slide (que tem `transform`), o `position: fixed` dele ficaria no lugar errado e o drop não acontece.
- Slides fora da tela recebem `inert` e `aria-hidden`, para o leitor de tela e o Tab não entrarem neles.

## Acessibilidade

- Todo campo tem `label` ligado por `htmlFor`; erro marca `aria-invalid`.
- Botões só com ícone têm `aria-label` ("Mostrar senha", "Slide anterior", "Mover bloco: …").
- As demos funcionam pelo teclado: espaço pega o item, setas movem, espaço solta.
- Animações decorativas (cursores flutuando) param com `prefers-reduced-motion`.
- O carrossel é um `aside` com `aria-roledescription="carrossel"`; cada slide diz "1 de 3".

## Arquivos

| O quê              | Onde                                                                  |
| ------------------ | --------------------------------------------------------------------- |
| Rotas              | `src/routes/auth/route.tsx`, `login.tsx`, `register.tsx`              |
| Layout e título    | `src/features/auth/auth-layout.tsx`                                   |
| Formulários        | `password-login-form.tsx`, `magic-link-form.tsx`, `register-form.tsx` |
| Email enviado      | `src/features/auth/check-email.tsx`                                   |
| Schemas            | `contracts/src/dtos/auth.ts`, `contracts/src/validations/auth.ts`     |
| Mensagens da API   | `src/features/auth/auth-error.ts`                                     |
| Carrossel          | `src/features/auth/showcase/login-showcase.tsx`                       |
| Demos e destaque   | `src/components/product-demos/`, `src/components/highlight.tsx`       |
| Tokens e animações | `src/index.css`                                                       |

## Para estender

- **Novo slide:** adicione um item em `VSlides` com rótulo, título (use `Highlight` com `active`), descrição e uma demo. Demos com arrasto precisam do próprio `DndContext` e, se usarem `DragOverlay`, do portal.
- **Nova tela de auth** (esqueci a senha, redefinir senha): crie a rota em `src/routes/auth/` para herdar o layout, use `AuthHeading` no topo e `CheckEmail` quando o próximo passo for o email.
