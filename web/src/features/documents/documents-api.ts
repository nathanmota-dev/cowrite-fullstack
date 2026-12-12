import {
  FPaginatedResponseSchema,
  type TCreateDocumentRequest,
  type TDocumentContent,
  type TListDocumentsQuery,
  type TUpdateDocumentRequest,
  VDocumentContentResponseSchema,
  VDocumentResponseSchema,
} from '@cowrite/contracts'
import { z } from 'zod'
import { FApiRequest } from '@/lib/api-client'

const VDocumentsPageSchema = FPaginatedResponseSchema(VDocumentResponseSchema)

/**
 * Path of a document (or of one of its sub-resources, such as `/content`), with the share link
 * token when the person entered by one.
 */
function FDocumentPath(VDocumentId: string, VLinkToken?: string, VSubPath = ''): string {
  const VQuery = VLinkToken ? `?link=${encodeURIComponent(VLinkToken)}` : ''
  return `/documents/${VDocumentId}${VSubPath}${VQuery}`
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

export function FGetDocumentContent(VDocumentId: string, VLinkToken?: string) {
  return FApiRequest(FDocumentPath(VDocumentId, VLinkToken, '/content'), {
    schema: VDocumentContentResponseSchema,
  })
}

export function FSaveDocumentContent(
  VDocumentId: string,
  VContent: TDocumentContent,
  VLinkToken?: string,
) {
  return FApiRequest(FDocumentPath(VDocumentId, VLinkToken, '/content'), {
    method: 'PUT',
    body: { content: VContent },
    schema: VDocumentContentResponseSchema,
  })
}
