import type { TCreateShareLinkRequest, TInviteMemberRequest, TShareRole } from '@cowrite/contracts'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { VDocumentKeys } from '@/features/documents/document-queries'
import {
  FCreateShareLink,
  FInviteMember,
  FListMembers,
  FListShareLinks,
  FRemoveMember,
  FRevokeShareLink,
  FUpdateMember,
} from './sharing-api'

export const VSharingKeys = {
  members: (VDocumentId: string) => ['sharing', VDocumentId, 'members'] as const,
  links: (VDocumentId: string) => ['sharing', VDocumentId, 'links'] as const,
}

export function FUseMembers(VDocumentId: string) {
  return useQuery({
    queryKey: VSharingKeys.members(VDocumentId),
    queryFn: () => FListMembers(VDocumentId),
  })
}

export function FUseShareLinks(VDocumentId: string) {
  return useQuery({
    queryKey: VSharingKeys.links(VDocumentId),
    queryFn: () => FListShareLinks(VDocumentId),
  })
}

// The lists reload even when a change fails: the failure often means the list is out of date
// (the member already left, for example). Returning the promise keeps the mutation pending
// until the list shows the new state.

export function FUseInviteMember(VDocumentId: string) {
  const VQueryClient = useQueryClient()
  return useMutation({
    mutationFn: (VBody: TInviteMemberRequest) => FInviteMember(VDocumentId, VBody),
    onSettled: () =>
      VQueryClient.invalidateQueries({ queryKey: VSharingKeys.members(VDocumentId) }),
  })
}

export function FUseUpdateMember(VDocumentId: string) {
  const VQueryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ userId: VUserId, role: VRole }: { userId: string; role: TShareRole }) =>
      FUpdateMember(VDocumentId, VUserId, { role: VRole }),
    onSettled: () =>
      VQueryClient.invalidateQueries({ queryKey: VSharingKeys.members(VDocumentId) }),
  })
}

export function FUseRemoveMember(VDocumentId: string) {
  const VQueryClient = useQueryClient()
  return useMutation({
    mutationFn: (VUserId: string) => FRemoveMember(VDocumentId, VUserId),
    onSettled: () =>
      VQueryClient.invalidateQueries({ queryKey: VSharingKeys.members(VDocumentId) }),
  })
}

export function FUseLeaveDocument() {
  const VQueryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      documentId: VDocumentId,
      userId: VUserId,
    }: Record<'documentId' | 'userId', string>) => FRemoveMember(VDocumentId, VUserId),
    onSuccess: (_VResult, { documentId: VDocumentId }) =>
      VQueryClient.removeQueries({ queryKey: VDocumentKeys.details(VDocumentId) }),
    onSettled: () => VQueryClient.invalidateQueries({ queryKey: VDocumentKeys.lists() }),
  })
}

export function FUseCreateShareLink(VDocumentId: string) {
  const VQueryClient = useQueryClient()
  return useMutation({
    mutationFn: (VBody: TCreateShareLinkRequest) => FCreateShareLink(VDocumentId, VBody),
    onSettled: () => VQueryClient.invalidateQueries({ queryKey: VSharingKeys.links(VDocumentId) }),
  })
}

export function FUseRevokeShareLink(VDocumentId: string) {
  const VQueryClient = useQueryClient()
  return useMutation({
    mutationFn: (VLinkId: string) => FRevokeShareLink(VDocumentId, VLinkId),
    onSettled: () => VQueryClient.invalidateQueries({ queryKey: VSharingKeys.links(VDocumentId) }),
  })
}
