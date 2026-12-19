import { z } from 'zod'

const VRedisUrlSchema = z.url({ protocol: /^rediss?$/ })

const VEnvBaseSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().default('0.0.0.0'),
  PORT: z.coerce.number().default(3333),
  DATABASE_URL: z.url(),
  COLLAB_REDIS_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((VValue) => VValue === 'true'),
  REDIS_URL: z.string().optional(),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url().default('http://localhost:3333'),
  WEB_URL: z.url().default('http://localhost:5173'),
  // Empty (as in the example file) means no key: the emails are only logged.
  RESEND_API_KEY: z
    .string()
    .optional()
    .transform((VValue) => VValue || undefined),
  EMAIL_FROM: z.string().default('Cowrite <onboarding@resend.dev>'),
  OTEL_SERVICE_NAME: z.string().min(1).default('cowrite-api'),
  // Empty means unset: in development the telemetry SDK defaults to http://localhost:4318.
  OTEL_EXPORTER_OTLP_ENDPOINT: z
    .string()
    .optional()
    .transform((VValue) => VValue || undefined)
    .pipe(z.url().optional()),
  OTEL_SDK_DISABLED: z
    .enum(['true', 'false'])
    .optional()
    .transform((VValue) => VValue === 'true'),
  OTEL_METRIC_EXPORT_INTERVAL: z
    .string()
    .optional()
    .transform((VValue) => (VValue ? Number(VValue) : undefined))
    .pipe(z.number().int().min(1000).optional()),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
})

export const VEnvSchema = VEnvBaseSchema.transform((VConfig, VContext) => {
  if (!VConfig.COLLAB_REDIS_ENABLED) return { ...VConfig, REDIS_URL: undefined }
  const VUrl = VRedisUrlSchema.safeParse(VConfig.REDIS_URL)
  if (VUrl.success) return { ...VConfig, REDIS_URL: VUrl.data }
  VContext.addIssue({
    code: 'custom',
    path: ['REDIS_URL'],
    message: 'A redis:// or rediss:// URL is required when COLLAB_REDIS_ENABLED is true',
  })
  return z.NEVER
})

export const VEnv = VEnvSchema.parse(process.env)
