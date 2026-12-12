import { z } from 'zod'
import { VDocumentRoleSchema } from '../enums/document-role'
import { VDocumentTitleSchema } from '../validations/document'
import { VPaginationQuerySchema } from './pagination'

export const VDocumentResponseSchema = z
  .object({
    id: z.uuid(),
    title: z.string().describe('Document title. Empty means untitled.'),
    ownerId: z.uuid(),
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

export const VListDocumentsQuerySchema = VPaginationQuerySchema

export type TListDocumentsQuery = z.infer<typeof VListDocumentsQuerySchema>
