import { z } from 'zod'

/**
 * Email of an account.
 */
export const VEmailSchema = z.email('Informe um email válido')

/**
 * Display name of an account. May be empty: the name is optional.
 */
export const VUserNameSchema = z.string().trim().max(100, 'Use até 100 caracteres')

/**
 * Password of a new account: the Better Auth limits the API enforces, 8 to 128 characters.
 */
export const VPasswordSchema = z
  .string()
  .min(8, 'A senha precisa ter pelo menos 8 caracteres')
  .max(128, 'A senha pode ter até 128 caracteres')
