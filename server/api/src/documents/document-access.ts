import { FHasMinRole, type TDocumentRole, VDocumentRoleRank } from '@cowrite/contracts'
import { eq } from 'drizzle-orm'
import type { FastifyRequest } from 'fastify'
import { CAppError } from '../common/errors/app-error'
import { VDb } from '../db'
import { type TDocumentRow, VDocuments } from '../db/schema'

declare module 'fastify' {
  interface FastifyRequest {
    document?: TDocumentRow
    documentRole?: TDocumentRole
  }
}

export interface IResolvedDocumentAccess {
  document: TDocumentRow
  role: TDocumentRole
}

/**
 * Effective role of a user in a document, or `null` when the user has no role (or the document
 * does not exist). Every source that applies grants a role and the highest one wins:
 * 1. owner of the document;
 * 2. explicit member (`document_members`), added by the sharing phase;
 * 3. role of the share link used to enter (`share_links`), added by the sharing phase.
 * This is the only place that decides access: routes and the collaboration server call it.
 */
export async function FResolveDocumentRole(VInput: {
  documentId: string
  userId: string
}): Promise<IResolvedDocumentAccess | null> {
  const [VDocument] = await VDb.select()
    .from(VDocuments)
    .where(eq(VDocuments.id, VInput.documentId))
    .limit(1)
  if (!VDocument) return null

  const VGrantedRoles: TDocumentRole[] = []
  if (VDocument.ownerId === VInput.userId) VGrantedRoles.push('owner')
  // Members and share links join here, in the sharing phase.

  const VRole = FHighestRole(VGrantedRoles)
  return VRole ? { document: VDocument, role: VRole } : null
}

function FHighestRole(VRoles: TDocumentRole[]): TDocumentRole | null {
  let VHighest: TDocumentRole | null = null
  for (const VRole of VRoles) {
    if (!VHighest || VDocumentRoleRank[VRole] > VDocumentRoleRank[VHighest]) VHighest = VRole
  }
  return VHighest
}

/**
 * `preHandler` for the routes of one document (`:documentId`). Runs after `FRequireSession`.
 * No role at all answers 404 `DocumentNotFound`, so the document's existence stays hidden; a
 * role below `VMinRole` answers 403 `Forbidden`. Loads `request.document` and
 * `request.documentRole` for the handler.
 */
export function FRequireDocumentRole(VMinRole: TDocumentRole) {
  return async function FDocumentRolePreHandler(VRequest: FastifyRequest): Promise<void> {
    if (!VRequest.user) throw new CAppError('Unauthorized')
    const { documentId: VDocumentId } = VRequest.params as { documentId: string }

    const VAccess = await FResolveDocumentRole({
      documentId: VDocumentId,
      userId: VRequest.user.id,
    })
    if (!VAccess) throw new CAppError('DocumentNotFound')
    if (!FHasMinRole(VAccess.role, VMinRole)) throw new CAppError('Forbidden')

    VRequest.document = VAccess.document
    VRequest.documentRole = VAccess.role
  }
}
