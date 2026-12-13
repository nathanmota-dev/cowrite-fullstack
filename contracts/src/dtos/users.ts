import { z } from 'zod'
import { VUserRoleSchema } from '../enums/user-role'
import { VUserNameSchema } from '../validations/auth'
import { VPaginationQuerySchema } from './pagination'

export const VUserResponseSchema = z
  .object({
    id: z.uuid(),
    name: z.string().describe('Display name. Empty means the person did not tell one.'),
    email: z.email(),
    emailVerified: z.boolean(),
    role: VUserRoleSchema,
    isAnonymous: z.boolean().describe('Guest who entered by a share link, without an account.'),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: 'UserResponse' })

export type TUserResponse = z.infer<typeof VUserResponseSchema>

export const VUserDetailResponseSchema = VUserResponseSchema.extend({
  ownedDocumentsCount: z
    .number()
    .int()
    .describe('Documents the user owns. Deleting the user deletes them.'),
}).meta({ id: 'UserDetailResponse' })

export type TUserDetailResponse = z.infer<typeof VUserDetailResponseSchema>

export const VListUsersQuerySchema = VPaginationQuerySchema.extend({
  search: z.string().trim().max(254).optional().describe('Part of the name or of the email.'),
  type: z
    .enum(['account', 'guest'])
    .default('account')
    .describe('`account`: people who signed up. `guest`: anonymous users of share links.'),
})

export type TListUsersQuery = z.infer<typeof VListUsersQuerySchema>

export const VUpdateUserRequestSchema = z
  .object({
    name: VUserNameSchema.optional(),
    role: VUserRoleSchema.optional(),
  })
  .refine((VBody) => VBody.name !== undefined || VBody.role !== undefined, {
    message: 'Informe o nome ou o papel',
    path: ['name'],
  })
  .meta({ id: 'UpdateUserRequest' })

export type TUpdateUserRequest = z.infer<typeof VUpdateUserRequestSchema>

export const VUserParamsSchema = z.object({
  userId: z.uuid().describe('User id.'),
})

export type TUserParams = z.infer<typeof VUserParamsSchema>

/**
 * A login of a user. Never carries the session token, which would let the reader act as them.
 */
export const VUserSessionResponseSchema = z
  .object({
    id: z.uuid(),
    ipAddress: z.string().nullable(),
    userAgent: z.string().nullable(),
    isCurrent: z.boolean().describe('Whether this is the session that made the request.'),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime().describe('Last renewal; a session in use is renewed once a day.'),
    expiresAt: z.iso.datetime(),
  })
  .meta({ id: 'UserSessionResponse' })

export type TUserSessionResponse = z.infer<typeof VUserSessionResponseSchema>

export const VUserSessionParamsSchema = VUserParamsSchema.extend({
  sessionId: z.uuid().describe('Session id.'),
})

export type TUserSessionParams = z.infer<typeof VUserSessionParamsSchema>
