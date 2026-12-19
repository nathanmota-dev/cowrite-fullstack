import type { IncomingMessage } from 'node:http'
import type { Duplex } from 'node:stream'
import { type TDocumentRole, VDocumentParamsSchema } from '@cowrite/contracts'
import { fromNodeHeaders } from 'better-auth/node'
import { VAuth } from '../auth/auth'
import { VEnv } from '../config/env'
import { FResolveDocumentRole } from '../documents/document-access'

const VCollabPathPattern = /^\/collab\/([^/]+)$/
const VWebOrigin = new URL(VEnv.WEB_URL).origin

const VRefusalStatus = {
  UnknownPath: '404 Not Found',
  InvalidOrigin: '403 Forbidden',
  NoSession: '401 Unauthorized',
  NoRole: '403 Forbidden',
  ShuttingDown: '503 Service Unavailable',
  UnexpectedError: '500 Internal Server Error',
} as const

export type TCollabRefusal = keyof typeof VRefusalStatus

export interface ICollabIdentity {
  sessionId: string
  documentId: string
  userId: string
  name: string
  isAnonymous: boolean
  role: TDocumentRole
  linkToken?: string
}

export type TUpgradeDecision =
  | { refusal: TCollabRefusal; identity?: undefined }
  | { refusal?: undefined; identity: ICollabIdentity }

/**
 * Decides who may open the socket. An upgrade skips Fastify's routes and `preHandler`s, so every
 * check is here: path, origin, session and role, in this order. The origin check is what stops
 * another site from opening the socket with the person's cookie, since CORS does not cover
 * WebSocket. No role and no document get the same answer, so a document's existence stays hidden.
 */
export async function FAuthorizeUpgrade(VRequest: IncomingMessage): Promise<TUpgradeDecision> {
  const [VPathname = '', VQuery = ''] = (VRequest.url ?? '').split('?', 2)
  const VParams = VDocumentParamsSchema.safeParse({
    documentId: VCollabPathPattern.exec(VPathname)?.[1],
  })
  if (!VParams.success) return { refusal: 'UnknownPath' }

  if (VRequest.headers.origin !== VWebOrigin) return { refusal: 'InvalidOrigin' }

  const VSession = await VAuth.api.getSession({ headers: fromNodeHeaders(VRequest.headers) })
  if (!VSession) return { refusal: 'NoSession' }

  const VLinkToken = new URLSearchParams(VQuery).get('link') || undefined
  const VAccess = await FResolveDocumentRole({
    documentId: VParams.data.documentId,
    userId: VSession.user.id,
    linkToken: VLinkToken,
  })
  if (!VAccess) return { refusal: 'NoRole' }

  return {
    identity: {
      sessionId: VSession.session.id,
      // The stored id, not the one in the URL: `ABC…` and `abc…` are the same document and must
      // share the room.
      documentId: VAccess.document.id,
      userId: VSession.user.id,
      name: VSession.user.name,
      isAnonymous: Boolean(VSession.user.isAnonymous),
      role: VAccess.role,
      linkToken: VLinkToken,
    },
  }
}

/** Answers the upgrade with a plain HTTP error and closes the connection. */
export function FRefuseUpgrade(VSocket: Duplex, VRefusal: TCollabRefusal): void {
  if (VSocket.destroyed) return
  // Destroying right after `end` could drop the answer before it is sent.
  VSocket.once('finish', () => VSocket.destroy())
  VSocket.end(
    `HTTP/1.1 ${VRefusalStatus[VRefusal]}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`,
  )
}
