import {
  FPaginatedResponseSchema,
  type TCreateDocumentRequest,
  type TPaginationQuery,
  type TUpdateDocumentRequest,
  VDocumentResponseSchema,
} from '@cowrite/contracts'
import { z } from 'zod'
import { FApiRequest } from '@/lib/api-client'

const VDocumentsPageSchema = FPaginatedResponseSchema(VDocumentResponseSchema)

export function FListDocuments({ page: VPage, pageSize: VPageSize }: TPaginationQuery) {
  return FApiRequest(`/documents?page=${VPage}&pageSize=${VPageSize}`, {
    schema: VDocumentsPageSchema,
  })
}

export function FGetDocument(VDocumentId: string) {
  return FApiRequest(`/documents/${VDocumentId}`, { schema: VDocumentResponseSchema })
}

export function FCreateDocument(VBody: TCreateDocumentRequest) {
  return FApiRequest('/documents', {
    method: 'POST',
    body: VBody,
    schema: VDocumentResponseSchema,
  })
}

export function FRenameDocument(VDocumentId: string, VBody: TUpdateDocumentRequest) {
  return FApiRequest(`/documents/${VDocumentId}`, {
    method: 'PATCH',
    body: VBody,
    schema: VDocumentResponseSchema,
  })
}

export function FDeleteDocument(VDocumentId: string) {
  return FApiRequest(`/documents/${VDocumentId}`, { method: 'DELETE', schema: z.null() })
}
