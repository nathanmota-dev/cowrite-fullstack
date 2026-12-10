---
paths:
  - "**/*.ts"
---

# TypeScript Conventions

Apply these rules whenever you write, rename, or review a `.ts` file in this repository.

They apply to `.ts` files only. `.tsx` files (React components and routes) follow the usual
React style instead: PascalCase components, camelCase variables, functions and hooks, and the
names a library requires (TanStack Router's `export const Route`). A `.tsx` file still imports
and uses the prefixed names that `.ts` files export (`FFetchHealth`, `VEnv`).

`pnpm lint` (Biome) enforces these rules on `.ts` files.

## Identifier prefixes

Every name you declare carries a one-letter prefix that says what kind of symbol it is.

| Symbol | Prefix | Casing | Example |
| --- | --- | --- | --- |
| Interface | `I` | PascalCase | `IUser`, `IErrorDefinition` |
| Type alias | `T` | PascalCase | `TErrorCode`, `THealthResponse` |
| Generic type parameter | `T` | PascalCase | `TItem`, `TValue` |
| Class | `C` | PascalCase | `CAppError`, `CUserRepository` |
| Variable | `V` | PascalCase | `VEnv`, `VUserSchema` |
| Function | `F` | PascalCase | `FBuildApp`, `FFetchHealth` |
| Method | `M` | PascalCase | `MFindById`, `MToggle` |

Rules:

- Every symbol uses an uppercase prefix followed by a PascalCase name, so the whole identifier is PascalCase: `I` + `User` = `IUser`, `V` + `IsDark` = `VIsDark`, `M` + `Toggle` = `MToggle`.
- Never use camelCase for a declared name.
- Variables include `const` and `let`, module-level constants (zod schemas, tables, config), class fields and properties, function and callback parameters, `catch` bindings and destructured names (`const { data: VData } = ...`).
- Functions include `function` declarations and functions assigned to a variable (`const FFormatDate = (...) => ...`, `export const FHealthRoutes: FastifyPluginAsyncZod = async (VApp) => {}`). The linter accepts `V` or `F` on a variable, so pick `F` yourself whenever the value is a function.
- Methods are functions declared inside a class.
- An unused parameter keeps its prefix after an underscore: `_VRequest`.
- Never stack prefixes or leave a name without one.

These keep their own names, because the name is not yours to choose:

- Properties of object literals, interfaces, types and zod object shapes. They describe data (JSON fields, env vars, table columns), so they use the casing of that data: `{ status: 'ok' }`, `DATABASE_URL`, `createdAt`.
- Names imported from third-party packages (`Fastify`, `z`, `postgres`).
- Built-in members you override or assign (`this.name`, `toString()`).

Example:

```ts
import { z } from 'zod'

export type TTheme = 'light' | 'dark'

export interface IThemeState {
  theme: TTheme
}

export const VThemeSchema = z.enum(['light', 'dark'])

export function FGetSystemTheme(): TTheme {
  const VPrefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
  return VPrefersDark ? 'dark' : 'light'
}

export class CThemeStore {
  private VTheme: TTheme = FGetSystemTheme()

  MToggle(): TTheme {
    this.VTheme = this.VTheme === 'dark' ? 'light' : 'dark'
    return this.VTheme
  }
}
```

## File names

Name `.ts` files in **kebab-case**: all lowercase, words separated by hyphens.

```text
app-error.ts
error-handler.ts
error-handler.test.ts
health-routes.ts
vite.config.ts
route-tree.gen.ts
```

Rules:

- Use only lowercase letters, digits, and hyphens in each part of the name. A dotted suffix is fine when it says what kind of file it is: `.test.ts`, `.config.ts`, `.gen.ts`, `.d.ts`.
- Do not use camelCase, PascalCase, snake_case, or spaces (`errorHandler.ts`, `ErrorHandler.ts`, and `error_handler.ts` are all wrong).
- Do not put the symbol prefix in the file name: class `CAppError` lives in `app-error.ts`, not `c-app-error.ts`.
- A test sits next to the file it tests, with the same base name: `health.ts` and `health.test.ts`.
- Use the same kebab-case style for folder names.
