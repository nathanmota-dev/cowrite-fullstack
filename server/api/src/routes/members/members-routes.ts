import {
  VDocumentMemberResponseSchema,
  VDocumentParamsSchema,
  VInviteMemberRequestSchema,
  VMemberParamsSchema,
  VUpdateMemberRequestSchema,
} from '@cowrite/contracts'
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod'
import { FRequireAccount, FRequireSession, FSessionUser } from '../../auth/session-plugin'
import { FErrorResponses } from '../../common/docs/error-responses'
import { CAppError } from '../../common/errors/app-error'
import {
  FIncrementMemberInvited,
  FIncrementMemberRemoved,
  FIncrementMemberRoleUpdated,
} from '../../common/telemetry/metrics'
import { FWithSpan } from '../../common/telemetry/spans'
import { FDocumentAccess, FRequireDocumentRole } from '../../documents/document-access'
import {
  FInviteMember,
  FListMembers,
  FRemoveMember,
  FUpdateMemberRole,
} from '../../documents/members-service'

const VDocumentNotFound = 'No document with this id that you can access (`DocumentNotFound`).'
const VForbidden =
  'Only the owner can (`Forbidden`), and guests need an account (`AccountRequired`).'
const VMemberNotFound =
  'No document that you can access (`DocumentNotFound`) or this person is not a member (`UserNotFound`).'

/**
 * Members of a document, under `/documents/:documentId/members`.
 */
export const FMembersRoutes: FastifyPluginAsyncZod = async (VApp) => {
  VApp.get(
    '/',
    {
      preHandler: [FRequireSession, FRequireAccount, FRequireDocumentRole('owner')],
      schema: {
        tags: ['Sharing'],
        summary: 'List the members of a document',
        description: 'Everyone invited, in the order of the invites. The owner is not listed.',
        params: VDocumentParamsSchema,
        response: {
          200: z.array(VDocumentMemberResponseSchema).describe('The members.'),
          ...FErrorResponses({ 400: true, 401: true, 403: VForbidden, 404: VDocumentNotFound }),
        },
      },
    },
    async (VRequest) =>
      FWithSpan('sharing.list_members', { 'cowrite.document.id': VRequest.params.documentId }, () =>
        FListMembers(VRequest.params.documentId),
      ),
  )

  VApp.post(
    '/',
    {
      preHandler: [FRequireSession, FRequireAccount, FRequireDocumentRole('owner')],
      schema: {
        tags: ['Sharing'],
        summary: 'Invite a member',
        description:
          'Gives a role to an existing account. Inviting a member again changes the role. No email is sent.',
        params: VDocumentParamsSchema,
        body: VInviteMemberRequestSchema,
        response: {
          201: VDocumentMemberResponseSchema.describe('The member, with the new role.'),
          ...FErrorResponses({
            400: true,
            401: true,
            403: VForbidden,
            404: 'No document that you can access (`DocumentNotFound`) or no account with this email (`UserNotFound`).',
            409: 'The email is of the owner (`Conflict`).',
          }),
        },
      },
    },
    async (VRequest, VReply) => {
      const VDocument = FDocumentAccess(VRequest).document
      const VMember = await FWithSpan(
        'sharing.invite_member',
        { 'cowrite.document.id': VDocument.id, 'cowrite.sharing.role': VRequest.body.role },
        () => FInviteMember(VDocument, VRequest.body),
      )
      FIncrementMemberInvited(VMember.role)
      VRequest.log.info(
        {
          documentId: VDocument.id,
          actorUserId: FSessionUser(VRequest).id,
          targetUserId: VMember.userId,
          role: VMember.role,
        },
        'document member invited',
      )
      return VReply.status(201).send(VMember)
    },
  )

  VApp.patch(
    '/:userId',
    {
      preHandler: [FRequireSession, FRequireAccount, FRequireDocumentRole('owner')],
      schema: {
        tags: ['Sharing'],
        summary: 'Change the role of a member',
        params: VMemberParamsSchema,
        body: VUpdateMemberRequestSchema,
        response: {
          200: VDocumentMemberResponseSchema.describe('The member, with the new role.'),
          ...FErrorResponses({ 400: true, 401: true, 403: VForbidden, 404: VMemberNotFound }),
        },
      },
    },
    async (VRequest) => {
      const VMember = await FWithSpan(
        'sharing.update_member_role',
        {
          'cowrite.document.id': VRequest.params.documentId,
          'cowrite.sharing.role': VRequest.body.role,
        },
        () => FUpdateMemberRole({ ...VRequest.params, ...VRequest.body }),
      )
      FIncrementMemberRoleUpdated(VMember.role)
      VRequest.log.info(
        {
          documentId: VRequest.params.documentId,
          actorUserId: FSessionUser(VRequest).id,
          targetUserId: VMember.userId,
          role: VMember.role,
        },
        'document member role updated',
      )
      return VMember
    },
  )

  VApp.delete(
    '/:userId',
    {
      preHandler: [FRequireSession, FRequireAccount, FRequireDocumentRole('viewer')],
      schema: {
        tags: ['Sharing'],
        summary: 'Remove a member',
        description: 'The owner removes anyone; a member removes only themself (leaves).',
        params: VMemberParamsSchema,
        response: {
          204: z.null().describe('The person is no longer a member.'),
          ...FErrorResponses({
            400: true,
            401: true,
            403: 'Members only remove themselves (`Forbidden`), and guests need an account (`AccountRequired`).',
            404: VMemberNotFound,
          }),
        },
      },
    },
    async (VRequest, VReply) => {
      const VActorId = FSessionUser(VRequest).id
      const VIsSelf = VRequest.params.userId === VActorId
      if (FDocumentAccess(VRequest).role !== 'owner' && !VIsSelf) throw new CAppError('Forbidden')

      const VRemovalType = VIsSelf ? 'self' : 'owner'
      await FWithSpan(
        'sharing.remove_member',
        {
          'cowrite.document.id': VRequest.params.documentId,
          'cowrite.sharing.removal_type': VRemovalType,
        },
        () => FRemoveMember(VRequest.params),
      )
      FIncrementMemberRemoved(VRemovalType)
      VRequest.log.info(
        {
          documentId: VRequest.params.documentId,
          actorUserId: VActorId,
          targetUserId: VRequest.params.userId,
          removalType: VRemovalType,
        },
        'document member removed',
      )
      return VReply.status(204).send(null)
    },
  )
}
