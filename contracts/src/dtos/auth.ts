import { z } from 'zod'
import { VEmailSchema, VPasswordSchema } from '../validations/auth'

/**
 * Body of `POST /api/auth/sign-in/email`. The password only needs to be filled: its rules are
 * checked when the account is created.
 */
export const VSignInRequestSchema = z
  .object({
    email: VEmailSchema,
    password: z.string().min(1, 'Informe sua senha'),
  })
  .meta({ id: 'SignInRequest' })

export type TSignInRequest = z.infer<typeof VSignInRequestSchema>

/**
 * Body of `POST /api/auth/sign-in/magic-link`.
 */
export const VMagicLinkRequestSchema = z
  .object({
    email: VEmailSchema,
  })
  .meta({ id: 'MagicLinkRequest' })

export type TMagicLinkRequest = z.infer<typeof VMagicLinkRequestSchema>

/**
 * Body of `POST /api/auth/sign-up/email`. The name is optional: empty means no name yet.
 */
export const VSignUpRequestSchema = z
  .object({
    name: z
      .string()
      .trim()
      .max(100, 'Use até 100 caracteres')
      .describe('Display name; may be empty.'),
    email: VEmailSchema,
    password: VPasswordSchema,
  })
  .meta({ id: 'SignUpRequest' })

export type TSignUpRequest = z.infer<typeof VSignUpRequestSchema>
