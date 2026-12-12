import { z } from 'zod'
import { VDocumentRoleSchema } from '../enums/document-role'
import { VDocumentTitleSchema } from '../validations/document'
import { VPaginationQuerySchema } from './pagination'

export const VDocumentResponseSchema = z
  .object({
    id: z.uuid(),
    title: z.string().describe('Document title. Empty means untitled.'),
    ownerId: z.uuid(),
    ownerName: z.string().describe('Display name of the owner. Empty means no name.'),
    role: VDocumentRoleSchema.describe('Effective role of the person who asked.'),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .meta({ id: 'DocumentResponse' })

export type TDocumentResponse = z.infer<typeof VDocumentResponseSchema>

export const VCreateDocumentRequestSchema = z
  .object({
    title: VDocumentTitleSchema.optional(),
  })
  .meta({ id: 'CreateDocumentRequest' })

export type TCreateDocumentRequest = z.infer<typeof VCreateDocumentRequestSchema>

export const VUpdateDocumentRequestSchema = z
  .object({
    title: VDocumentTitleSchema,
  })
  .meta({ id: 'UpdateDocumentRequest' })

export type TUpdateDocumentRequest = z.infer<typeof VUpdateDocumentRequestSchema>

export const VDocumentParamsSchema = z.object({
  documentId: z.uuid().describe('Document id.'),
})

export type TDocumentParams = z.infer<typeof VDocumentParamsSchema>

/**
 * Optional query of the routes of one document: the token of the share link used to enter.
 */
export const VDocumentAccessQuerySchema = z.object({
  link: z.string().min(1).optional().describe('Token of a share link, from the document URL.'),
})

export type TDocumentAccessQuery = z.infer<typeof VDocumentAccessQuerySchema>

export const VListDocumentsQuerySchema = VPaginationQuerySchema.extend({
  scope: z
    .enum(['owned', 'shared'])
    .default('owned')
    .describe('`owned`: documents I own. `shared`: documents I was invited to.'),
})

export type TListDocumentsQuery = z.infer<typeof VListDocumentsQuerySchema>
