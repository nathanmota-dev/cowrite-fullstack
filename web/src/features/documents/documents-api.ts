import {
  FPaginatedResponseSchema,
  type TCreateDocumentRequest,
  type TListDocumentsQuery,
  type TUpdateDocumentRequest,
  VDocumentResponseSchema,
} from '@cowrite/contracts'
import { z } from 'zod'
import { FApiRequest } from '@/lib/api-client'

const VDocumentsPageSchema = FPaginatedResponseSchema(VDocumentResponseSchema)

/**
 * Path of a document, with the share link
 * token when the person entered by one.
 */
function FDocumentPath(VDocumentId: string, VLinkToken?: string): string {
  const VQuery = VLinkToken ? `?link=${encodeURIComponent(VLinkToken)}` : ''
  return `/documents/${VDocumentId}${VQuery}`
}

export function FListDocuments({
  scope: VScope,
  page: VPage,
  pageSize: VPageSize,
}: TListDocumentsQuery) {
  return FApiRequest(`/documents?scope=${VScope}&page=${VPage}&pageSize=${VPageSize}`, {
    schema: VDocumentsPageSchema,
  })
}

export function FGetDocument(VDocumentId: string, VLinkToken?: string) {
  return FApiRequest(FDocumentPath(VDocumentId, VLinkToken), { schema: VDocumentResponseSchema })
}

export function FCreateDocument(VBody: TCreateDocumentRequest) {
  return FApiRequest('/documents', {
    method: 'POST',
    body: VBody,
    schema: VDocumentResponseSchema,
  })
}

export function FRenameDocument(
  VDocumentId: string,
  VBody: TUpdateDocumentRequest,
  VLinkToken?: string,
) {
  return FApiRequest(FDocumentPath(VDocumentId, VLinkToken), {
    method: 'PATCH',
    body: VBody,
    schema: VDocumentResponseSchema,
  })
}

export function FDeleteDocument(VDocumentId: string) {
  return FApiRequest(`/documents/${VDocumentId}`, { method: 'DELETE', schema: z.null() })
}
