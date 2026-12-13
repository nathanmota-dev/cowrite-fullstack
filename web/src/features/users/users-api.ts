import {
  FPaginatedResponseSchema,
  type TListUsersQuery,
  type TUpdateUserRequest,
  VUserDetailResponseSchema,
  VUserResponseSchema,
  VUserSessionResponseSchema,
} from '@cowrite/contracts'
import { z } from 'zod'
import { FApiRequest } from '@/lib/api-client'

const VUsersPageSchema = FPaginatedResponseSchema(VUserResponseSchema)

function FUserPath(VUserId: string, VSubPath = ''): string {
  return `/admin/users/${encodeURIComponent(VUserId)}${VSubPath}`
}

export function FListUsers(VQuery: TListUsersQuery) {
  const VParams = new URLSearchParams({
    type: VQuery.type,
    page: String(VQuery.page),
    pageSize: String(VQuery.pageSize),
  })
  if (VQuery.search) VParams.set('search', VQuery.search)
  return FApiRequest(`/admin/users?${VParams}`, { schema: VUsersPageSchema })
}

export function FGetUser(VUserId: string) {
  return FApiRequest(FUserPath(VUserId), { schema: VUserDetailResponseSchema })
}

export function FUpdateUser(VUserId: string, VBody: TUpdateUserRequest) {
  return FApiRequest(FUserPath(VUserId), {
    method: 'PATCH',
    body: VBody,
    schema: VUserDetailResponseSchema,
  })
}

export function FDeleteUser(VUserId: string) {
  return FApiRequest(FUserPath(VUserId), { method: 'DELETE', schema: z.null() })
}

export function FListUserSessions(VUserId: string) {
  return FApiRequest(FUserPath(VUserId, '/sessions'), {
    schema: z.array(VUserSessionResponseSchema),
  })
}

/** Revokes one session, or every session of the user when no id is given. */
export function FRevokeUserSessions(VUserId: string, VSessionId?: string) {
  return FApiRequest(FUserPath(VUserId, VSessionId ? `/sessions/${VSessionId}` : '/sessions'), {
    method: 'DELETE',
    schema: z.null(),
  })
}
