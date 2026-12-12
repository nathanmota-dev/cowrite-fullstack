import { z } from 'zod'
import { VShareRoleSchema } from '../enums/share-role'
import { VDocumentParamsSchema } from './documents'

export const VShareLinkResponseSchema = z
  .object({
    id: z.uuid(),
    role: VShareRoleSchema,
    expiresAt: z.iso.datetime().nullable().describe('`null` means the link does not expire.'),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: 'ShareLinkResponse' })

export type TShareLinkResponse = z.infer<typeof VShareLinkResponseSchema>

export const VCreatedShareLinkResponseSchema = VShareLinkResponseSchema.extend({
  token: z
    .string()
    .describe('Goes in the URL as `?link=`. Only this response has it: the API keeps a hash.'),
}).meta({ id: 'CreatedShareLinkResponse' })

export type TCreatedShareLinkResponse = z.infer<typeof VCreatedShareLinkResponseSchema>

export const VCreateShareLinkRequestSchema = z
  .object({
    role: VShareRoleSchema,
    expiresInDays: z
      .int()
      .min(1)
      .max(365)
      .optional()
      .describe('Days until the link expires, 1 to 365. Without it the link does not expire.'),
  })
  .meta({ id: 'CreateShareLinkRequest' })

export type TCreateShareLinkRequest = z.infer<typeof VCreateShareLinkRequestSchema>

export const VShareLinkParamsSchema = VDocumentParamsSchema.extend({
  linkId: z.uuid().describe('Share link id.'),
})

export type TShareLinkParams = z.infer<typeof VShareLinkParamsSchema>
