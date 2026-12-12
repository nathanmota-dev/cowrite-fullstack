import type { TDocumentResponse, TUpdateDocumentRequest } from '@cowrite/contracts'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  FCreateDocument,
  FDeleteDocument,
  FGetDocument,
  FListDocuments,
  FRenameDocument,
} from './documents-api'

export const VDocumentsPageSize = 20

/** Query keys of the documents feature, in one place so invalidation stays consistent. */
export const VDocumentKeys = {
  all: ['documents'] as const,
  lists: () => [...VDocumentKeys.all, 'list'] as const,
  list: (VPage: number) => [...VDocumentKeys.lists(), VPage] as const,
  detail: (VDocumentId: string) => [...VDocumentKeys.all, 'detail', VDocumentId] as const,
}

export function FUseDocuments(VPage: number) {
  return useQuery({
    queryKey: VDocumentKeys.list(VPage),
    queryFn: () => FListDocuments({ page: VPage, pageSize: VDocumentsPageSize }),
    placeholderData: keepPreviousData,
  })
}

export function FUseDocument(VDocumentId: string) {
  return useQuery({
    queryKey: VDocumentKeys.detail(VDocumentId),
    queryFn: () => FGetDocument(VDocumentId),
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

export function FUseRenameDocument() {
  const VQueryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id: VId, ...VBody }: TUpdateDocumentRequest & { id: string }) =>
      FRenameDocument(VId, VBody),
    onSuccess: (VDocument: TDocumentResponse) => {
      VQueryClient.setQueryData(VDocumentKeys.detail(VDocument.id), VDocument)
      void VQueryClient.invalidateQueries({ queryKey: VDocumentKeys.lists() })
    },
  })
}

export function FUseDeleteDocument() {
  const VQueryClient = useQueryClient()
  return useMutation({
    mutationFn: (VDocumentId: string) => FDeleteDocument(VDocumentId),
    onSuccess: (_VResult, VDocumentId) => {
      VQueryClient.removeQueries({ queryKey: VDocumentKeys.detail(VDocumentId) })
      void VQueryClient.invalidateQueries({ queryKey: VDocumentKeys.lists() })
    },
  })
}
