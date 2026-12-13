import type {
  TListUsersQuery,
  TPaginatedResponse,
  TUpdateUserRequest,
  TUserDetailResponse,
  TUserResponse,
} from '@cowrite/contracts'
import { and, asc, count, desc, eq, ilike, or } from 'drizzle-orm'
import { CAppError } from '../common/errors/app-error'
import { VDb } from '../db'
import { VDocumentMembers, VDocuments, VUser } from '../db/schema'
import { FNotifyPermissionChanged } from '../documents/permission-events'

type TUserRow = typeof VUser.$inferSelect
type TTransaction = Parameters<Parameters<typeof VDb.transaction>[0]>[0]

function FToUserResponse(VRow: TUserRow): TUserResponse {
  return {
    id: VRow.id,
    name: VRow.name,
    email: VRow.email,
    emailVerified: VRow.emailVerified,
    role: VRow.role,
    isAnonymous: VRow.isAnonymous,
    createdAt: VRow.createdAt.toISOString(),
  }
}

/**
 * Users, newest first. The search matches any part of the name or email, ignoring case.
 */
export async function FListUsers(
  VInput: TListUsersQuery,
): Promise<TPaginatedResponse<TUserResponse>> {
  // `%`, `_` and `\` typed by the person are text, not wildcards.
  const VPattern = VInput.search ? `%${VInput.search.replace(/[\\%_]/g, '\\$&')}%` : undefined
  const VWhere = and(
    eq(VUser.isAnonymous, VInput.type === 'guest'),
    VPattern ? or(ilike(VUser.name, VPattern), ilike(VUser.email, VPattern)) : undefined,
  )
  const [VRows, [VTotal]] = await Promise.all([
    VDb.select()
      .from(VUser)
      .where(VWhere)
      .orderBy(desc(VUser.createdAt), desc(VUser.id))
      .limit(VInput.pageSize)
      .offset((VInput.page - 1) * VInput.pageSize),
    VDb.select({ value: count() }).from(VUser).where(VWhere),
  ])

  return {
    items: VRows.map(FToUserResponse),
    page: VInput.page,
    pageSize: VInput.pageSize,
    total: VTotal?.value ?? 0,
  }
}

export async function FGetUser(VUserId: string): Promise<TUserDetailResponse> {
  const [[VRow], [VOwned]] = await Promise.all([
    VDb.select().from(VUser).where(eq(VUser.id, VUserId)),
    VDb.select({ value: count() }).from(VDocuments).where(eq(VDocuments.ownerId, VUserId)),
  ])
  if (!VRow) throw new CAppError('UserNotFound')
  return { ...FToUserResponse(VRow), ownedDocumentsCount: VOwned?.value ?? 0 }
}

/**
 * Locks every admin, always in the same order, and checks that the actor still is one. Without
 * the lock, two admins demoting or deleting each other at the same time would leave none.
 */
async function FLockAdmins(VTx: TTransaction, VActorId: string): Promise<void> {
  const VAdmins = await VTx.select({ id: VUser.id })
    .from(VUser)
    .where(eq(VUser.role, 'admin'))
    .orderBy(asc(VUser.id))
    .for('update')
  if (!VAdmins.some((VAdmin) => VAdmin.id === VActorId)) throw new CAppError('Forbidden')
}

/**
 * Changes the name or the global role. An admin never changes their own role, so there is always
 * at least one admin left. `roleChanged` tells whether the role is different from before.
 */
export async function FUpdateUser(VInput: {
  actorId: string
  userId: string
  changes: TUpdateUserRequest
}): Promise<{ user: TUserDetailResponse; roleChanged: boolean }> {
  const VRoleChanged = await VDb.transaction(async (VTx) => {
    await FLockAdmins(VTx, VInput.actorId)
    const [VTarget] = await VTx.select()
      .from(VUser)
      .where(eq(VUser.id, VInput.userId))
      .for('update')
    if (!VTarget) throw new CAppError('UserNotFound')
    if (VTarget.isAnonymous) throw new CAppError('Conflict', 'A guest cannot be edited.')

    const VChanged = VInput.changes.role !== undefined && VInput.changes.role !== VTarget.role
    if (VChanged && VInput.userId === VInput.actorId) {
      throw new CAppError('Conflict', 'You cannot change your own role.')
    }
    await VTx.update(VUser)
      .set({ name: VInput.changes.name, role: VInput.changes.role })
      .where(eq(VUser.id, VInput.userId))
    return VChanged
  })
  return { user: await FGetUser(VInput.userId), roleChanged: VRoleChanged }
}

/**
 * Deletes a user for good. The foreign keys take along the sessions, the logins, the memberships
 * and the documents the user owns, including the ones shared with other people.
 */
export async function FDeleteUser(VInput: { actorId: string; userId: string }): Promise<void> {
  if (VInput.userId === VInput.actorId) {
    throw new CAppError('Conflict', 'You cannot delete your own user.')
  }

  const VDocumentIds = await VDb.transaction(async (VTx) => {
    await FLockAdmins(VTx, VInput.actorId)
    const VOwned = await VTx.select({ id: VDocuments.id })
      .from(VDocuments)
      .where(eq(VDocuments.ownerId, VInput.userId))
    const VShared = await VTx.select({ id: VDocumentMembers.documentId })
      .from(VDocumentMembers)
      .where(eq(VDocumentMembers.userId, VInput.userId))
    const VDeleted = await VTx.delete(VUser)
      .where(eq(VUser.id, VInput.userId))
      .returning({ id: VUser.id })
    if (VDeleted.length === 0) throw new CAppError('UserNotFound')
    return [...VOwned, ...VShared].map((VDocument) => VDocument.id)
  })
  await Promise.all(VDocumentIds.map((VDocumentId) => FNotifyPermissionChanged(VDocumentId)))
}
