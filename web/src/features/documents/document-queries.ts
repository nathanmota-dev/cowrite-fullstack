import type {
  TDocumentContent,
  TDocumentResponse,
  TListDocumentsQuery,
  TUpdateDocumentRequest,
} from '@cowrite/contracts'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  FCreateDocument,
  FDeleteDocument,
  FGetDocument,
  FGetDocumentContent,
  FListDocuments,
  FRenameDocument,
  FSaveDocumentContent,
} from './documents-api'

export const VDocumentsPageSize = 20

export type TDocumentsScope = TListDocumentsQuery['scope']

/** Query keys of the documents feature, in one place so invalidation stays consistent. */
export const VDocumentKeys = {
  all: ['documents'] as const,
  lists: () => [...VDocumentKeys.all, 'list'] as const,
  list: (VScope: TDocumentsScope, VPage: number) =>
    [...VDocumentKeys.lists(), VScope, VPage] as const,
  /** Every cached view of a document, whatever link it was opened with. */
  details: (VDocumentId: string) => [...VDocumentKeys.all, 'detail', VDocumentId] as const,
  /** The link is part of the key because it changes the role in the answer. */
  detail: (VDocumentId: string, VLinkToken?: string) =>
    [...VDocumentKeys.details(VDocumentId), VLinkToken ?? null] as const,
  /** The content, apart from the details so a rename does not touch it. */
  content: (VDocumentId: string, VLinkToken?: string) =>
    [...VDocumentKeys.all, 'content', VDocumentId, VLinkToken ?? null] as const,
}

export function FUseDocuments({
  scope: VScope,
  page: VPage,
}: {
  scope: TDocumentsScope
  page: number
}) {
  return useQuery({
    queryKey: VDocumentKeys.list(VScope, VPage),
    queryFn: () => FListDocuments({ scope: VScope, page: VPage, pageSize: VDocumentsPageSize }),
    placeholderData: keepPreviousData,
  })
}

export function FUseDocument({
  documentId: VDocumentId,
  linkToken: VLinkToken,
}: {
  documentId: string
  linkToken?: string
}) {
  return useQuery({
    queryKey: VDocumentKeys.detail(VDocumentId, VLinkToken),
    queryFn: () => FGetDocument(VDocumentId, VLinkToken),
  })
}

export function FUseCreateDocument() {
  const VQueryClient = useQueryClient()
  return useMutation({
    mutationFn: () => FCreateDocument({}),
    onSuccess: (VDocument) => {
      VQueryClient.setQueryData(VDocumentKeys.detail(VDocument.id), VDocument)
      void VQueryClient.invalidateQueries({ queryKey: VDocumentKeys.lists() })
    },
  })
}

export function FUseRenameDocument(VLinkToken?: string) {
  const VQueryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id: VId, ...VBody }: TUpdateDocumentRequest & { id: string }) =>
      FRenameDocument(VId, VBody, VLinkToken),
    onSuccess: (VDocument: TDocumentResponse) => {
      VQueryClient.setQueryData(VDocumentKeys.detail(VDocument.id, VLinkToken), VDocument)
      void VQueryClient.invalidateQueries({ queryKey: VDocumentKeys.lists() })
    },
  })
}

export function FUseDeleteDocument() {
  const VQueryClient = useQueryClient()
  return useMutation({
    mutationFn: (VDocumentId: string) => FDeleteDocument(VDocumentId),
    onSuccess: (_VResult, VDocumentId) => {
      VQueryClient.removeQueries({ queryKey: VDocumentKeys.details(VDocumentId) })
      void VQueryClient.invalidateQueries({ queryKey: VDocumentKeys.lists() })
    },
  })
}

/**
 * Content of a document. Always fetched fresh when the editor opens (`gcTime: 0`) and never
 * refetched behind its back, since the editor only reads it once.
 */
export function FUseDocumentContent({
  documentId: VDocumentId,
  linkToken: VLinkToken,
}: {
  documentId: string
  linkToken?: string
}) {
  return useQuery({
    queryKey: VDocumentKeys.content(VDocumentId, VLinkToken),
    queryFn: () => FGetDocumentContent(VDocumentId, VLinkToken),
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
}

export function FUseSaveDocumentContent({
  documentId: VDocumentId,
  linkToken: VLinkToken,
}: {
  documentId: string
  linkToken?: string
}) {
  const VQueryClient = useQueryClient()
  return useMutation({
    mutationFn: (VContent: TDocumentContent) =>
      FSaveDocumentContent(VDocumentId, VContent, VLinkToken),
    onSuccess: () => {
      void VQueryClient.invalidateQueries({ queryKey: VDocumentKeys.lists() })
    },
  })
}
