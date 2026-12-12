import type { TDocumentMemberResponse, TInviteMemberRequest, TShareRole } from '@cowrite/contracts'
import { and, asc, eq } from 'drizzle-orm'
import { CAppError } from '../common/errors/app-error'
import { VDb } from '../db'
import { type TDocumentRow, VDocumentMembers, VUser } from '../db/schema'
import { FNotifyPermissionChanged } from './permission-events'

const VMemberColumns = {
  userId: VDocumentMembers.userId,
  name: VUser.name,
  email: VUser.email,
  role: VDocumentMembers.role,
  createdAt: VDocumentMembers.createdAt,
}

function FSelectMembers() {
  return VDb.select(VMemberColumns)
    .from(VDocumentMembers)
    .innerJoin(VUser, eq(VUser.id, VDocumentMembers.userId))
}

type TMemberRow = Awaited<ReturnType<typeof FSelectMembers>>[number]

function FToMemberResponse(VRow: TMemberRow): TDocumentMemberResponse {
  return { ...VRow, createdAt: VRow.createdAt.toISOString() }
}

function FMemberCondition(VDocumentId: string, VUserId: string) {
  return and(eq(VDocumentMembers.documentId, VDocumentId), eq(VDocumentMembers.userId, VUserId))
}

/**
 * Members of a document, in the order they were invited. The owner is not a member.
 */
export async function FListMembers(VDocumentId: string): Promise<TDocumentMemberResponse[]> {
  const VRows = await FSelectMembers()
    .where(eq(VDocumentMembers.documentId, VDocumentId))
    .orderBy(asc(VDocumentMembers.createdAt), asc(VDocumentMembers.userId))
  return VRows.map(FToMemberResponse)
}

/**
 * Gives a role to the account with this email; inviting a member again changes the role.
 * Guests have no account, so their placeholder email counts as not found.
 */
export async function FInviteMember(
  VDocument: TDocumentRow,
  VInput: TInviteMemberRequest,
): Promise<TDocumentMemberResponse> {
  // Better Auth stores every email in lowercase.
  const [VInvited] = await VDb.select()
    .from(VUser)
    .where(and(eq(VUser.email, VInput.email.toLowerCase()), eq(VUser.isAnonymous, false)))
    .limit(1)
  if (!VInvited) throw new CAppError('UserNotFound')
  if (VInvited.id === VDocument.ownerId) {
    throw new CAppError('Conflict', 'This person already owns the document.')
  }

  const [VMember] = await VDb.insert(VDocumentMembers)
    .values({ documentId: VDocument.id, userId: VInvited.id, role: VInput.role })
    .onConflictDoUpdate({
      target: [VDocumentMembers.documentId, VDocumentMembers.userId],
      set: { role: VInput.role },
    })
    .returning()
  if (!VMember) throw new Error('The invite returned no row')
  await FNotifyPermissionChanged(VDocument.id)

  return FToMemberResponse({
    userId: VInvited.id,
    name: VInvited.name,
    email: VInvited.email,
    role: VMember.role,
    createdAt: VMember.createdAt,
  })
}

export async function FUpdateMemberRole(VInput: {
  documentId: string
  userId: string
  role: TShareRole
}): Promise<TDocumentMemberResponse> {
  await VDb.update(VDocumentMembers)
    .set({ role: VInput.role })
    .where(FMemberCondition(VInput.documentId, VInput.userId))
  const [VRow] = await FSelectMembers().where(FMemberCondition(VInput.documentId, VInput.userId))
  if (!VRow) throw new CAppError('UserNotFound')
  await FNotifyPermissionChanged(VInput.documentId)
  return FToMemberResponse(VRow)
}

export async function FRemoveMember(VInput: { documentId: string; userId: string }): Promise<void> {
  const VRows = await VDb.delete(VDocumentMembers)
    .where(FMemberCondition(VInput.documentId, VInput.userId))
    .returning({ userId: VDocumentMembers.userId })
  if (VRows.length === 0) throw new CAppError('UserNotFound')
  await FNotifyPermissionChanged(VInput.documentId)
}
