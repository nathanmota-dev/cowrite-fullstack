import { createHash, randomBytes } from 'node:crypto'
import type {
  TCreatedShareLinkResponse,
  TCreateShareLinkRequest,
  TShareLinkResponse,
} from '@cowrite/contracts'
import { and, desc, eq, gt, isNull, or, sql } from 'drizzle-orm'
import { CAppError } from '../common/errors/app-error'
import { VDb } from '../db'
import { type TShareLinkRow, VShareLinks } from '../db/schema'
import { FNotifyPermissionChanged } from './permission-events'

const VDayMs = 24 * 60 * 60 * 1000

export function FHashLinkToken(VToken: string): string {
  return createHash('sha256').update(VToken).digest('hex')
}

/**
 * Condition of a link that still gives access: not revoked and not expired.
 */
export function FActiveLinkCondition() {
  return and(
    isNull(VShareLinks.revokedAt),
    or(isNull(VShareLinks.expiresAt), gt(VShareLinks.expiresAt, sql`now()`)),
  )
}

function FToShareLinkResponse(VRow: TShareLinkRow): TShareLinkResponse {
  return {
    id: VRow.id,
    role: VRow.role,
    expiresAt: VRow.expiresAt?.toISOString() ?? null,
    createdAt: VRow.createdAt.toISOString(),
  }
}

/**
 * Links that still give access, newest first. Never includes the token.
 */
export async function FListShareLinks(VDocumentId: string): Promise<TShareLinkResponse[]> {
  const VRows = await VDb.select()
    .from(VShareLinks)
    .where(and(eq(VShareLinks.documentId, VDocumentId), FActiveLinkCondition()))
    .orderBy(desc(VShareLinks.createdAt), desc(VShareLinks.id))
  return VRows.map(FToShareLinkResponse)
}

/**
 * Creates a link and returns its token, which is not stored and cannot be read again.
 */
export async function FCreateShareLink(
  VInput: { documentId: string; createdBy: string } & TCreateShareLinkRequest,
): Promise<TCreatedShareLinkResponse> {
  const VToken = randomBytes(32).toString('base64url')
  const [VRow] = await VDb.insert(VShareLinks)
    .values({
      documentId: VInput.documentId,
      createdBy: VInput.createdBy,
      role: VInput.role,
      tokenHash: FHashLinkToken(VToken),
      expiresAt: VInput.expiresInDays ? new Date(Date.now() + VInput.expiresInDays * VDayMs) : null,
    })
    .returning()
  return { ...FToShareLinkResponse(VRow as TShareLinkRow), token: VToken }
}

/**
 * Revokes a link of this document. Revoking it again keeps the first date.
 */
export async function FRevokeShareLink(VInput: {
  documentId: string
  linkId: string
}): Promise<void> {
  const VRows = await VDb.update(VShareLinks)
    .set({ revokedAt: sql`coalesce(${VShareLinks.revokedAt}, now())` })
    .where(and(eq(VShareLinks.id, VInput.linkId), eq(VShareLinks.documentId, VInput.documentId)))
    .returning({ id: VShareLinks.id })
  if (VRows.length === 0) throw new CAppError('ShareLinkNotFound')
  await FNotifyPermissionChanged(VInput.documentId)
}
