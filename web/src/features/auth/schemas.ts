import { z } from 'zod'

const VEmailField = z.email('Informe um email válido')

export const VPasswordLoginSchema = z.object({
  email: VEmailField,
  password: z.string().min(1, 'Informe sua senha'),
})

export const VMagicLinkSchema = z.object({
  email: VEmailField,
})

// Same limits as the API (Better Auth defaults): 8 to 128 characters.
export const VRegisterSchema = z.object({
  name: z.string().trim().min(1, 'Informe seu nome').max(100, 'Use até 100 caracteres'),
  email: VEmailField,
  password: z
    .string()
    .min(8, 'A senha precisa ter pelo menos 8 caracteres')
    .max(128, 'A senha pode ter até 128 caracteres'),
})

export type TPasswordLoginInput = z.infer<typeof VPasswordLoginSchema>
export type TMagicLinkInput = z.infer<typeof VMagicLinkSchema>
export type TRegisterInput = z.infer<typeof VRegisterSchema>
