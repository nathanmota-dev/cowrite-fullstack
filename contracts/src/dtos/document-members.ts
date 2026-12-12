import { z } from 'zod'
import { VShareRoleSchema } from '../enums/share-role'
import { VEmailSchema } from '../validations/auth'
import { VDocumentParamsSchema } from './documents'

export const VDocumentMemberResponseSchema = z
  .object({
    userId: z.uuid(),
    name: z.string().describe('Display name. Empty means the person did not tell one.'),
    email: z.email(),
    role: VShareRoleSchema,
    createdAt: z.iso.datetime().describe('When the person was first invited.'),
  })
  .meta({ id: 'DocumentMemberResponse' })

export type TDocumentMemberResponse = z.infer<typeof VDocumentMemberResponseSchema>

export const VInviteMemberRequestSchema = z
  .object({
    email: VEmailSchema.describe('Email of an existing account.'),
    role: VShareRoleSchema,
  })
  .meta({ id: 'InviteMemberRequest' })

export type TInviteMemberRequest = z.infer<typeof VInviteMemberRequestSchema>

export const VUpdateMemberRequestSchema = z
  .object({
    role: VShareRoleSchema,
  })
  .meta({ id: 'UpdateMemberRequest' })

export type TUpdateMemberRequest = z.infer<typeof VUpdateMemberRequestSchema>

export const VMemberParamsSchema = VDocumentParamsSchema.extend({
  userId: z.uuid().describe('User id of the member.'),
})

export type TMemberParams = z.infer<typeof VMemberParamsSchema>
