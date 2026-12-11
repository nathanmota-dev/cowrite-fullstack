import { z } from 'zod'

const VEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().default('0.0.0.0'),
  PORT: z.coerce.number().default(3333),
  DATABASE_URL: z.url(),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url().default('http://localhost:3333'),
  WEB_URL: z.url().default('http://localhost:5173'),
  // Empty (as in the example file) means no key: the emails are only logged.
  RESEND_API_KEY: z
    .string()
    .optional()
    .transform((VValue) => VValue || undefined),
  EMAIL_FROM: z.string().default('Cowrite <onboarding@resend.dev>'),
})

export const VEnv = VEnvSchema.parse(process.env)
