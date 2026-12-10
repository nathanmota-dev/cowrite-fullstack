---
name: api-patterns
description: Conventions of the cowrite API (Fastify + zod) for request and response shapes, status codes, the error format, DTOs in the contracts package, and endpoint documentation in Swagger/Scalar. Load before adding or changing an endpoint, DTO, error code or API doc, so new routes answer and document themselves the same way as the existing ones.
---

# cowrite API patterns

Follow these rules for every new or changed endpoint, so all routes answer, fail and document
themselves the same way. The reference implementation is `GET /health`
(`server/api/src/routes/health/health-routes.ts`) and the error handling in
`server/api/src/common/errors/`.

Names follow the TypeScript conventions rule (`V`, `F`, `T`, `I`, `C` prefixes in `.ts` files).

## Where things live

| Path | Holds |
| --- | --- |
| `contracts/src/dtos/<feature>.ts` | The feature's request/response DTOs: zod schemas and inferred types, shared by `web` and `server/api`. `dtos/pagination.ts` holds `VPaginationQuerySchema` and `FPaginatedResponseSchema`. |
| `contracts/src/errors/` | `error-codes.ts` (`VErrorCodeSchema`, every code the API answers) and `error-response.ts` (`VErrorResponseSchema`, the error body). |
| `contracts/src/enums/<name>.ts` | Enumerations shared by more than one DTO or by the web app (`VUserRoleSchema = z.enum([...])`). |
| `contracts/src/validations/<name>.ts` | Field rules reused by several DTOs (`VEmailSchema`, `VPasswordSchema`), so a limit changes in one place. |
| `server/api/src/routes/<feature>/<feature>-routes.ts` | One Fastify plugin per feature (`FUsersRoutes`), registered in `src/app.ts` with its prefix. |
| `server/api/src/common/errors/` | `VErrorCatalog` (code -> status and message), `CAppError`, `FErrorHandler`. |
| `server/api/src/common/docs/` | `FRegisterDocs` (Swagger + Scalar, list of tags) and `FErrorResponses` (documents error responses). |

## DTOs (contracts)

Every request and response shape is a zod schema in `contracts/src/dtos/`, never declared inside the
API or the web app. Everything is re-exported from `contracts/src/index.ts`, and consumers import
from `@cowrite/contracts` only. The API validates and documents with it; the web app parses responses and builds forms
(`zodResolver`) with the same schema.

```ts
import { z } from 'zod'

export const VUserResponseSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    email: z.email(),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: 'UserResponse' })

export type TUserResponse = z.infer<typeof VUserResponseSchema>

export const VCreateUserRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(120).describe('Display name.'),
    email: z.email().max(254),
  })
  .meta({ id: 'CreateUserRequest' })

export type TCreateUserRequest = z.infer<typeof VCreateUserRequestSchema>

export const VUserParamsSchema = z.object({
  id: z.uuid().describe('User id.'),
})
```

Rules:

- A DTO builds on `enums/` and `validations/` instead of repeating an enum or a field rule; an enum or rule used by a single DTO stays in that DTO's file.
- Names: `VCreate<X>RequestSchema`, `VUpdate<X>RequestSchema`, `V<X>QuerySchema` (query string), `V<X>ParamsSchema` (path params), `V<X>ResponseSchema`, each with its type `T<...>` from `z.infer`.
- Reusable objects (requests and responses) get `.meta({ id: '<Name>' })`, with no `V` prefix or `Schema` suffix: it becomes their name under `components.schemas` in OpenAPI.
- Field names are camelCase JSON. Ids are `z.uuid()`, dates are ISO strings (`z.iso.datetime()`), enums are `z.enum([...])` of snake_case strings.
- Put every validation rule in the schema (`min`, `max`, `email`, `int`, `trim`), so the API answers it as `InvalidParameters` and the form shows the same message. Rules that span fields use `.superRefine` with a `path`, so the error lands on that field.
- Explain non-obvious fields with `.describe('...')` (units, limits, defaults); it shows in the docs.
- Query strings arrive as strings: use `z.coerce.number()` / `z.coerce.boolean()` there.
- Responses never carry secrets (password hashes, tokens, internal flags). Map the row to the response shape instead of returning the database row.
- A request DTO without a field is how clients are kept from setting it.

## Defining a route

```ts
import { VCreateUserRequestSchema, VUserParamsSchema, VUserResponseSchema } from '@cowrite/contracts'
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { FErrorResponses } from '../../common/docs/error-responses'
import { CAppError } from '../../common/errors/app-error'

export const FUsersRoutes: FastifyPluginAsyncZod = async (VApp) => {
  VApp.get(
    '/:id',
    {
      schema: {
        tags: ['Users'],
        summary: 'Get a user by id',
        params: VUserParamsSchema,
        response: {
          200: VUserResponseSchema.describe('The user.'),
          ...FErrorResponses({ 400: true, 404: 'No user with this id (`UserNotFound`).' }),
        },
      },
    },
    async (VRequest) => {
      const VUser = await FFindUser(VRequest.params.id)
      if (!VUser) throw new CAppError('UserNotFound')
      return VUser
    },
  )

  VApp.post(
    '/',
    {
      schema: {
        tags: ['Users'],
        summary: 'Create a user',
        description: 'Creates the user and sends the welcome email.',
        body: VCreateUserRequestSchema,
        response: {
          201: VUserResponseSchema.describe('The created user.'),
          ...FErrorResponses({ 400: true, 409: 'Email already in use (`EmailAlreadyInUse`).' }),
        },
      },
    },
    async (VRequest, VReply) => VReply.status(201).send(await FCreateUser(VRequest.body)),
  )
}
```

Register it in `src/app.ts` with the resource prefix: `VApp.register(FUsersRoutes, { prefix: '/users' })`.

Rules:

- Paths are plural, kebab-case resources (`/users`, `/writing-sessions/:id`), path params are camelCase (`:userId`).
- Handlers are thin: read the validated `params` / `query` / `body`, call the feature's logic, return the response. No `try/catch` and no hand-written error replies: throw `CAppError` and the error handler answers.
- Never validate a request by hand: put the schema in `params`, `querystring` or `body` and Fastify validates it before the handler runs.
- Every status the route can answer is in `response`, so the serializer checks the body and the docs list it.

## Swagger documentation (required on every route)

The OpenAPI spec is generated from the route schemas (`fastify-type-provider-zod` +
`@fastify/swagger`) and shown by Scalar at `http://localhost:3333/docs`
(raw spec: `/docs/openapi.json`). Each route needs:

- `tags`: one tag, the feature (`'Users'`). A new tag is also added, with a description, to the `tags` list in `common/docs/register-docs.ts`.
- `summary`: a short imperative phrase in sentence case, no period (`Create a user`).
- `description`: only when there is more to say: side effects (sends an email, revokes sessions), ordering, limits.
- `params`, `querystring`, `body`: the contract schemas.
- `response`: one entry per status, in ascending order.
  - Success schemas get `.describe('...')`, which becomes the response description.
  - Errors come from `FErrorResponses`. Pass `true` for the generic text, or a sentence naming the route's error codes in backticks: `` 'No user with this id (`UserNotFound`).' ``.
  - Every route with `params`, `querystring` or `body` documents `400`.
  - Routes that need login document `401`; routes limited by role or ownership also document `403`.
- Docs are written in English.

## Responses

| Status | When | Body |
| --- | --- | --- |
| 200 | Read, update, action with a result | The resource itself, no envelope (no `{ data: ... }`) |
| 201 | Created a resource | The created resource (`VReply.status(201).send(...)`) |
| 204 | Delete, action with no result | Empty: `VReply.status(204).send()`, documented as `204: z.null().describe('...')` |
| 400 | Invalid params, query or body | Error body with `errors` |
| 401 | Not logged in | Error body |
| 403 | Logged in, not allowed | Error body |
| 404 | Resource or route missing | Error body |
| 409 | Conflicts with existing data or the resource's state | Error body |
| 500 | Unexpected error | Error body, message never exposed |

Lists are paginated: the query extends `VPaginationQuerySchema` (`page` from 1, `pageSize` 1 to 100,
default 20) and the response is `FPaginatedResponseSchema(VItemSchema)`, giving
`{ items, page, pageSize, total }`. Order lists by a stable key (e.g. `createdAt`, then `id`).

## Errors

Every error has the same body (`VErrorResponseSchema`):

```json
{ "code": "InvalidParameters", "message": "One or more fields are invalid.", "errors": { "email": ["Invalid email address"] } }
```

- `code` is what clients switch on; `message` is a short English sentence for humans.
- `errors` only appears for `InvalidParameters`, keyed by field path (`email`, `items.0.quantity`). `FErrorHandler` fills it from the zod validation errors.
- `FErrorHandler` turns `CAppError` into its catalog status, and any other exception into `500 InternalError` (logged; its message is never sent). Unknown routes answer `404 RouteNotFound`.

Adding an error code:

1. Add it to `VErrorCodeSchema` in `contracts/src/errors/error-codes.ts`. Name it in PascalCase after what went wrong (`UserNotFound`, `EmailAlreadyInUse`).
2. Map it in `VErrorCatalog` (`server/api/src/common/errors/error-catalog.ts`) to a status and a default message. The catalog is the only place that knows the HTTP status.
3. Throw it with `throw new CAppError('UserNotFound')`, passing a message only when it adds detail.
4. Name it in the route's `FErrorResponses` description.

## Tests

- Route tests build the app with `FBuildApp({ logger: false })` and call it with `VApp.inject(...)`: no running server or port.
- Assert the status code and the body against the contract (`VUserResponseSchema.safeParse(VResponse.json()).success`), and for errors the `code`.
- Cover the success path and each documented error status.
- Test files sit next to the file they test: `users-routes.test.ts`.

## Checklist for a new endpoint

1. DTOs in `contracts/src/dtos/<feature>.ts` with validation, `.describe()` and `.meta({ id })`, reusing `enums/` and `validations/`; exported from `contracts/src/index.ts`.
2. Error codes in `VErrorCodeSchema` + `VErrorCatalog`, if needed.
3. Route in `routes/<feature>/<feature>-routes.ts` with `tags`, `summary`, schemas and one `response` entry per status; plugin registered in `app.ts`; new tag added to `register-docs.ts`.
4. Route tests for success and each error status.
5. Check the route in Scalar at `/docs`.
6. `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` green from the repository root.
