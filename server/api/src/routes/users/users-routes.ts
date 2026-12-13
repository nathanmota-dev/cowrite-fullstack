import {
  FPaginatedResponseSchema,
  VListUsersQuerySchema,
  VUpdateUserRequestSchema,
  VUserDetailResponseSchema,
  VUserParamsSchema,
  VUserResponseSchema,
  VUserSessionParamsSchema,
  VUserSessionResponseSchema,
} from '@cowrite/contracts'
import type { FastifyRequest } from 'fastify'
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod'
import { FRequireAdmin, FRequireSession, FSessionUser } from '../../auth/session-plugin'
import { FErrorResponses } from '../../common/docs/error-responses'
import {
  FIncrementUserDeleted,
  FIncrementUserRoleUpdated,
  FIncrementUserSessionsRevoked,
} from '../../common/telemetry/metrics'
import { FWithSpan } from '../../common/telemetry/spans'
import {
  FListUserSessions,
  FRevokeUserSession,
  FRevokeUserSessions,
} from '../../users/user-sessions-service'
import { FDeleteUser, FGetUser, FListUsers, FUpdateUser } from '../../users/users-service'

const VForbidden = 'Only an admin can (`Forbidden`).'
const VUserNotFound = 'No user with this id (`UserNotFound`).'

function FCurrentSessionId(VRequest: FastifyRequest): string {
  if (!VRequest.session) throw new Error('FRequireSession must run before this handler')
  return VRequest.session.id
}

/**
 * Admin area: users and their sessions, under `/admin/users`.
 */
export const FUsersRoutes: FastifyPluginAsyncZod = async (VApp) => {
  // On the whole plugin, so no route added here can be left open.
  VApp.addHook('preHandler', FRequireSession)
  VApp.addHook('preHandler', FRequireAdmin)

  VApp.get(
    '/',
    {
      schema: {
        tags: ['Users'],
        summary: 'List users',
        description: 'Newest first. Lists accounts by default; guests come with `type=guest`.',
        querystring: VListUsersQuerySchema,
        response: {
          200: FPaginatedResponseSchema(VUserResponseSchema).describe('A page of users.'),
          ...FErrorResponses({ 400: true, 401: true, 403: VForbidden }),
        },
      },
    },
    async (VRequest) =>
      FWithSpan('users.list', { 'cowrite.users.type': VRequest.query.type }, () =>
        FListUsers(VRequest.query),
      ),
  )

  VApp.get(
    '/:userId',
    {
      schema: {
        tags: ['Users'],
        summary: 'Get a user by id',
        params: VUserParamsSchema,
        response: {
          200: VUserDetailResponseSchema.describe('The user.'),
          ...FErrorResponses({ 400: true, 401: true, 403: VForbidden, 404: VUserNotFound }),
        },
      },
    },
    async (VRequest) =>
      FWithSpan('users.get', { 'cowrite.target_user.id': VRequest.params.userId }, () =>
        FGetUser(VRequest.params.userId),
      ),
  )

  VApp.patch(
    '/:userId',
    {
      schema: {
        tags: ['Users'],
        summary: 'Change the name or role of a user',
        description:
          'A new role applies from the next request of the user. Send at least one field.',
        params: VUserParamsSchema,
        body: VUpdateUserRequestSchema,
        response: {
          200: VUserDetailResponseSchema.describe('The updated user.'),
          ...FErrorResponses({
            400: true,
            401: true,
            403: VForbidden,
            404: VUserNotFound,
            409: 'Changing your own role, or editing a guest (`Conflict`).',
          }),
        },
      },
    },
    async (VRequest) => {
      const VActorId = FSessionUser(VRequest).id
      const VTargetId = VRequest.params.userId
      const { user: VUpdated, roleChanged: VRoleChanged } = await FWithSpan(
        'users.update',
        { 'cowrite.target_user.id': VTargetId },
        () => FUpdateUser({ actorId: VActorId, userId: VTargetId, changes: VRequest.body }),
      )
      if (VRoleChanged) FIncrementUserRoleUpdated(VUpdated.role)
      VRequest.log.info(
        {
          actorUserId: VActorId,
          targetUserId: VTargetId,
          role: VUpdated.role,
          roleChanged: VRoleChanged,
        },
        'user updated by admin',
      )
      return VUpdated
    },
  )

  VApp.delete(
    '/:userId',
    {
      schema: {
        tags: ['Users'],
        summary: 'Delete a user',
        description:
          'Permanent. Also deletes the sessions and every document the user owns, including the shared ones.',
        params: VUserParamsSchema,
        response: {
          204: z.null().describe('The user no longer exists.'),
          ...FErrorResponses({
            400: true,
            401: true,
            403: VForbidden,
            404: VUserNotFound,
            409: 'Deleting your own user (`Conflict`).',
          }),
        },
      },
    },
    async (VRequest, VReply) => {
      const VActorId = FSessionUser(VRequest).id
      const VTargetId = VRequest.params.userId
      await FWithSpan('users.delete', { 'cowrite.target_user.id': VTargetId }, () =>
        FDeleteUser({ actorId: VActorId, userId: VTargetId }),
      )
      FIncrementUserDeleted()
      VRequest.log.info({ actorUserId: VActorId, targetUserId: VTargetId }, 'user deleted by admin')
      return VReply.status(204).send(null)
    },
  )

  VApp.get(
    '/:userId/sessions',
    {
      schema: {
        tags: ['Users'],
        summary: 'List the active sessions of a user',
        description: 'Most recently used first. Session tokens are never returned.',
        params: VUserParamsSchema,
        response: {
          200: z.array(VUserSessionResponseSchema).describe('The active sessions.'),
          ...FErrorResponses({ 400: true, 401: true, 403: VForbidden, 404: VUserNotFound }),
        },
      },
    },
    async (VRequest) =>
      FWithSpan('users.list_sessions', { 'cowrite.target_user.id': VRequest.params.userId }, () =>
        FListUserSessions({
          userId: VRequest.params.userId,
          currentSessionId: FCurrentSessionId(VRequest),
        }),
      ),
  )

  VApp.delete(
    '/:userId/sessions',
    {
      schema: {
        tags: ['Users'],
        summary: 'Revoke every session of a user',
        description:
          'Signs the user out everywhere; they can sign in again. On your own user, keeps the current session.',
        params: VUserParamsSchema,
        response: {
          204: z.null().describe('The sessions were revoked.'),
          ...FErrorResponses({ 400: true, 401: true, 403: VForbidden, 404: VUserNotFound }),
        },
      },
    },
    async (VRequest, VReply) => {
      const VTargetId = VRequest.params.userId
      await FWithSpan('users.revoke_sessions', { 'cowrite.target_user.id': VTargetId }, () =>
        FRevokeUserSessions({ userId: VTargetId, currentSessionId: FCurrentSessionId(VRequest) }),
      )
      FIncrementUserSessionsRevoked('all')
      VRequest.log.info(
        { actorUserId: FSessionUser(VRequest).id, targetUserId: VTargetId },
        'user sessions revoked by admin',
      )
      return VReply.status(204).send(null)
    },
  )

  VApp.delete(
    '/:userId/sessions/:sessionId',
    {
      schema: {
        tags: ['Users'],
        summary: 'Revoke a session of a user',
        description: 'Signs that device out; the user can sign in again.',
        params: VUserSessionParamsSchema,
        response: {
          204: z.null().describe('The session was revoked.'),
          ...FErrorResponses({
            400: true,
            401: true,
            403: VForbidden,
            404: 'No user with this id (`UserNotFound`) or no active session of this user with this id (`SessionNotFound`).',
            409: 'Revoking the session that made the request (`Conflict`).',
          }),
        },
      },
    },
    async (VRequest, VReply) => {
      const { userId: VTargetId, sessionId: VSessionId } = VRequest.params
      await FWithSpan('users.revoke_session', { 'cowrite.target_user.id': VTargetId }, () =>
        FRevokeUserSession({
          userId: VTargetId,
          sessionId: VSessionId,
          currentSessionId: FCurrentSessionId(VRequest),
        }),
      )
      FIncrementUserSessionsRevoked('one')
      VRequest.log.info(
        { actorUserId: FSessionUser(VRequest).id, targetUserId: VTargetId, sessionId: VSessionId },
        'user session revoked by admin',
      )
      return VReply.status(204).send(null)
    },
  )
}
