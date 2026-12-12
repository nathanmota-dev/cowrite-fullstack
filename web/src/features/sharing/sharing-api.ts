import {
  type TCreateShareLinkRequest,
  type TInviteMemberRequest,
  type TUpdateMemberRequest,
  VCreatedShareLinkResponseSchema,
  VDocumentMemberResponseSchema,
  VShareLinkResponseSchema,
} from '@cowrite/contracts'
import { z } from 'zod'
import { FApiRequest } from '@/lib/api-client'

export function FListMembers(VDocumentId: string) {
  return FApiRequest(`/documents/${VDocumentId}/members`, {
    schema: z.array(VDocumentMemberResponseSchema),
  })
}

export function FInviteMember(VDocumentId: string, VBody: TInviteMemberRequest) {
  return FApiRequest(`/documents/${VDocumentId}/members`, {
    method: 'POST',
    body: VBody,
    schema: VDocumentMemberResponseSchema,
  })
}

export function FUpdateMember(VDocumentId: string, VUserId: string, VBody: TUpdateMemberRequest) {
  return FApiRequest(`/documents/${VDocumentId}/members/${VUserId}`, {
    method: 'PATCH',
    body: VBody,
    schema: VDocumentMemberResponseSchema,
  })
}

/** Removes a member; with the person's own id, leaves the document. */
export function FRemoveMember(VDocumentId: string, VUserId: string) {
  return FApiRequest(`/documents/${VDocumentId}/members/${VUserId}`, {
    method: 'DELETE',
    schema: z.null(),
  })
}

export function FListShareLinks(VDocumentId: string) {
  return FApiRequest(`/documents/${VDocumentId}/share-links`, {
    schema: z.array(VShareLinkResponseSchema),
  })
}

export function FCreateShareLink(VDocumentId: string, VBody: TCreateShareLinkRequest) {
  return FApiRequest(`/documents/${VDocumentId}/share-links`, {
    method: 'POST',
    body: VBody,
    schema: VCreatedShareLinkResponseSchema,
  })
}

export function FRevokeShareLink(VDocumentId: string, VLinkId: string) {
  return FApiRequest(`/documents/${VDocumentId}/share-links/${VLinkId}`, {
    method: 'DELETE',
    schema: z.null(),
  })
}
