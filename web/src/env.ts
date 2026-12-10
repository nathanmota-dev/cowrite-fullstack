import { z } from 'zod'

const VEnvSchema = z.object({
  VITE_API_URL: z.url().default('http://localhost:3333'),
})

export const VEnv = VEnvSchema.parse(import.meta.env)
