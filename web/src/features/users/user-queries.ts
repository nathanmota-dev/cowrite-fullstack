import type { TListUsersQuery, TUpdateUserRequest } from '@cowrite/contracts'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  FDeleteUser,
  FGetUser,
  FListUserSessions,
  FListUsers,
  FRevokeUserSessions,
  FUpdateUser,
} from './users-api'

export const VUsersPageSize = 20

export interface IUsersFilters {
  search: string
  type: TListUsersQuery['type']
  page: number
}

/** Query keys of the users feature, in one place so invalidation stays consistent. */
export const VUserKeys = {
  all: ['users'] as const,
  lists: () => [...VUserKeys.all, 'list'] as const,
  list: (VFilters: IUsersFilters) => [...VUserKeys.lists(), VFilters] as const,
  detail: (VUserId: string) => [...VUserKeys.all, 'detail', VUserId] as const,
  sessions: (VUserId: string) => [...VUserKeys.all, 'sessions', VUserId] as const,
}

export function FUseUsers(VFilters: IUsersFilters) {
  return useQuery({
    queryKey: VUserKeys.list(VFilters),
    queryFn: () => FListUsers({ ...VFilters, pageSize: VUsersPageSize }),
    placeholderData: keepPreviousData,
  })
}

export function FUseUser(VUserId: string) {
  return useQuery({ queryKey: VUserKeys.detail(VUserId), queryFn: () => FGetUser(VUserId) })
}

export function FUseUpdateUser(VUserId: string) {
  const VQueryClient = useQueryClient()
  return useMutation({
    mutationFn: (VBody: TUpdateUserRequest) => FUpdateUser(VUserId, VBody),
    onSuccess: (VUser) => {
      VQueryClient.setQueryData(VUserKeys.detail(VUserId), VUser)
      void VQueryClient.invalidateQueries({ queryKey: VUserKeys.lists() })
    },
  })
}

export function FUseDeleteUser(VUserId: string) {
  const VQueryClient = useQueryClient()
  return useMutation({
    mutationFn: () => FDeleteUser(VUserId),
    onSuccess: () => {
      VQueryClient.removeQueries({ queryKey: VUserKeys.detail(VUserId) })
      VQueryClient.removeQueries({ queryKey: VUserKeys.sessions(VUserId) })
      void VQueryClient.invalidateQueries({ queryKey: VUserKeys.lists() })
    },
  })
}

export function FUseUserSessions(VUserId: string) {
  return useQuery({
    queryKey: VUserKeys.sessions(VUserId),
    queryFn: () => FListUserSessions(VUserId),
  })
}

/** Revokes one session, or all of them without an id. */
export function FUseRevokeUserSessions(VUserId: string) {
  const VQueryClient = useQueryClient()
  return useMutation({
    mutationFn: (VSessionId?: string) => FRevokeUserSessions(VUserId, VSessionId),
    // Also after an error: the session may be gone already.
    onSettled: () => VQueryClient.invalidateQueries({ queryKey: VUserKeys.sessions(VUserId) }),
  })
}
