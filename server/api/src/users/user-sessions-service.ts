import type { TUserSessionResponse } from '@cowrite/contracts'
import { eq } from 'drizzle-orm'
import { VAuth } from '../auth/auth'
import { CAppError } from '../common/errors/app-error'
import { VDb } from '../db'
import { VUser } from '../db/schema'

/**
 * Sessions go through Better Auth's own adapter instead of the table, so this keeps working if
 * they move to another storage (Redis).
 */
async function FSessionAdapter() {
  return (await VAuth.$context).internalAdapter
}

async function FAssertUserExists(VUserId: string): Promise<void> {
  const [VRow] = await VDb.select({ id: VUser.id }).from(VUser).where(eq(VUser.id, VUserId))
  if (!VRow) throw new CAppError('UserNotFound')
}

/**
 * Active sessions of a user, the most recently used first.
 */
export async function FListUserSessions(VInput: {
  userId: string
  currentSessionId: string
}): Promise<TUserSessionResponse[]> {
  await FAssertUserExists(VInput.userId)
  const VSessions = await (await FSessionAdapter()).listSessions(VInput.userId, {
    onlyActiveSessions: true,
  })
  return VSessions.map((VSession) => ({
    id: VSession.id,
    ipAddress: VSession.ipAddress || null,
    userAgent: VSession.userAgent || null,
    isCurrent: VSession.id === VInput.currentSessionId,
    createdAt: VSession.createdAt.toISOString(),
    updatedAt: VSession.updatedAt.toISOString(),
    expiresAt: VSession.expiresAt.toISOString(),
  })).sort((VA, VB) => VB.updatedAt.localeCompare(VA.updatedAt))
}

export async function FRevokeUserSession(VInput: {
  userId: string
  sessionId: string
  currentSessionId: string
}): Promise<void> {
  if (VInput.sessionId === VInput.currentSessionId) {
    throw new CAppError('Conflict', 'Sign out to end your current session.')
  }
  await FAssertUserExists(VInput.userId)
  const VAdapter = await FSessionAdapter()
  const VSessions = await VAdapter.listSessions(VInput.userId, { onlyActiveSessions: true })
  const VSession = VSessions.find((VItem) => VItem.id === VInput.sessionId)
  if (!VSession) throw new CAppError('SessionNotFound')
  await VAdapter.deleteSession(VSession.token)
}

/**
 * Revokes every session of a user, except the one that made the request.
 */
export async function FRevokeUserSessions(VInput: {
  userId: string
  currentSessionId: string
}): Promise<void> {
  await FAssertUserExists(VInput.userId)
  const VAdapter = await FSessionAdapter()
  // Better Auth lists at most 100 sessions at a time.
  for (;;) {
    const VTokens = (await VAdapter.listSessions(VInput.userId))
      .filter((VSession) => VSession.id !== VInput.currentSessionId)
      .map((VSession) => VSession.token)
    if (VTokens.length === 0) return
    await VAdapter.deleteSessions(VTokens)
  }
}
