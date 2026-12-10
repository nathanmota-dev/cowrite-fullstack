import { z } from 'zod'
import { VErrorCodeSchema } from './error-codes'

/**
 * Body of every error response. `errors` only appears for `InvalidParameters`, keyed by
 * field path (`email`, `items.0.quantity`).
 */
export const VErrorResponseSchema = z
  .object({
    code: VErrorCodeSchema,
    message: z.string(),
    errors: z.record(z.string(), z.array(z.string())).optional(),
  })
  .meta({ id: 'ErrorResponse' })

export type TErrorResponse = z.infer<typeof VErrorResponseSchema>
