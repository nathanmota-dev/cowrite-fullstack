import { z } from 'zod'

/**
 * Response of `GET /health`.
 */
export const VHealthResponseSchema = z
  .object({
    status: z.literal('ok'),
    timestamp: z.iso.datetime().describe('Server time, in ISO 8601.'),
  })
  .meta({ id: 'HealthResponse' })

export type THealthResponse = z.infer<typeof VHealthResponseSchema>
