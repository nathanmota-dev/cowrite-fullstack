import { FHasMinRole, type TDocumentRole, VDocumentRoleRank } from '@cowrite/contracts'
import { and, eq } from 'drizzle-orm'
import type { FastifyRequest } from 'fastify'
import { CAppError } from '../common/errors/app-error'
import { FGetRequestSpan } from '../common/telemetry/fastify-telemetry-plugin'
import { FWithSpan } from '../common/telemetry/spans'
import { VDb } from '../db'
import { type TDocumentRow, VDocumentMembers, VDocuments, VShareLinks, VUser } from '../db/schema'
import { FActiveLinkCondition, FHashLinkToken } from './share-links-service'

declare module 'fastify' {
  interface FastifyRequest {
    documentAccess?: IResolvedDocumentAccess
  }
}

export interface IResolvedDocumentAccess {
  document: TDocumentRow
  ownerName: string
  role: TDocumentRole
}

/**
 * Effective role of a user in a document, or `null` when the user has no role (or the document
 * does not exist). Every source that applies grants a role and the highest one wins:
 * 1. owner of the document;
 * 2. explicit member (`document_members`);
 * 3. share link used to enter (`share_links`): of this document, not revoked and not expired.
 * One query reads the three. This is the only place that decides access: routes and the collaboration server call it.
 */
export async function FResolveDocumentRole(VInput: {
  documentId: string
  userId: string
  linkToken?: string
}): Promise<IResolvedDocumentAccess | null> {
  // An empty hash matches no link, so the join stays the same without a token.
  const VTokenHash = VInput.linkToken ? FHashLinkToken(VInput.linkToken) : ''
  // Both joins match at most one row: the member by primary key, the link by unique hash.
  const [VRow] = await VDb.select({
    document: VDocuments,
    ownerName: VUser.name,
    memberRole: VDocumentMembers.role,
    linkRole: VShareLinks.role,
  })
    .from(VDocuments)
    .innerJoin(VUser, eq(VUser.id, VDocuments.ownerId))
    .leftJoin(
      VDocumentMembers,
      and(
        eq(VDocumentMembers.documentId, VDocuments.id),
        eq(VDocumentMembers.userId, VInput.userId),
      ),
    )
    .leftJoin(
      VShareLinks,
      and(
        eq(VShareLinks.documentId, VDocuments.id),
        eq(VShareLinks.tokenHash, VTokenHash),
        FActiveLinkCondition(),
      ),
    )
    .where(eq(VDocuments.id, VInput.documentId))
    .limit(1)
  if (!VRow) return null

  const VGrantedRoles: TDocumentRole[] = []
  if (VRow.document.ownerId === VInput.userId) VGrantedRoles.push('owner')
  if (VRow.memberRole) VGrantedRoles.push(VRow.memberRole)
  if (VRow.linkRole) VGrantedRoles.push(VRow.linkRole)

  const VRole = FHighestRole(VGrantedRoles)
  return VRole ? { document: VRow.document, ownerName: VRow.ownerName, role: VRole } : null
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
 * role below `VMinRole` answers 403 `Forbidden`. Reads the share link token from `?link=` and
 * loads `request.documentAccess`, which the handler reads with `FDocumentAccess`.
 */
export function FRequireDocumentRole(VMinRole: TDocumentRole) {
  return async function FDocumentRolePreHandler(VRequest: FastifyRequest): Promise<void> {
    if (!VRequest.user) throw new CAppError('Unauthorized')
    const { documentId: VDocumentId } = VRequest.params as { documentId: string }
    // Not every route declares the query, so it may be unvalidated here (`?link=a&link=b`).
    const { link: VLink } = VRequest.query as { link?: unknown }

    const VLinkToken = typeof VLink === 'string' ? VLink : undefined
    const VViaLink = Boolean(VLinkToken)

    const VAccess = await FWithSpan(
      'auth.resolve_document_role',
      {
        'cowrite.document.id': VDocumentId,
        'cowrite.document.required_role': VMinRole,
        'cowrite.document.via_link': VViaLink,
      },
      async (VSpan) => {
        const VResolved = await FResolveDocumentRole({
          documentId: VDocumentId,
          userId: VRequest.user?.id ?? '',
          linkToken: VLinkToken,
        })
        if (!VResolved) {
          VSpan.setAttribute('cowrite.document.resolved_role', 'none')
          throw new CAppError('DocumentNotFound')
        }
        VSpan.setAttribute('cowrite.document.resolved_role', VResolved.role)
        FGetRequestSpan(VRequest)?.setAttributes({
          'cowrite.document.id': VDocumentId,
          'cowrite.document.role': VResolved.role,
          'cowrite.document.via_link': VViaLink,
        })
        if (!FHasMinRole(VResolved.role, VMinRole)) throw new CAppError('Forbidden')
        return VResolved
      },
    )

    VRequest.documentAccess = VAccess
  }
}

/**
 * The access loaded by `FRequireDocumentRole`, for the handlers that run after it.
 */
export function FDocumentAccess(VRequest: FastifyRequest): IResolvedDocumentAccess {
  if (!VRequest.documentAccess) {
    throw new Error('FRequireDocumentRole must run before this handler')
  }
  return VRequest.documentAccess
}
