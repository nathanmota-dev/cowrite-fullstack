import type { TPresenceUser } from '@cowrite/contracts'
import { type QueryClient, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { VDocumentKeys } from '@/features/documents/document-queries'
import { FGetDocument } from '@/features/documents/documents-api'
import { FIsAccessError } from '@/features/documents/documents-error'
import { CCollabSocket } from './collab-socket'

interface IUseCollabOptions {
  documentId: string
  linkToken?: string
  /** Set once the document loaded: before that nobody knows whether the person has access. */
  enabled: boolean
}

/**
 * Keeps the document's socket open while the page is mounted and tells who else is there. The
 * list is empty while disconnected: an old one could show people who already left.
 */
export function FUseCollab({
  documentId: VDocumentId,
  linkToken: VLinkToken,
  enabled: VEnabled,
}: IUseCollabOptions) {
  const VQueryClient = useQueryClient()
  const [VUsers, FSetUsers] = useState<TPresenceUser[]>([])

  useEffect(() => {
    if (!VEnabled) return

    const VSocket = new CCollabSocket({
      documentId: VDocumentId,
      linkToken: VLinkToken,
      onPresence: FSetUsers,
      onStatus: (VStatus) => {
        if (VStatus !== 'connected') FSetUsers([])
      },
      canRetry: () => FCanRetry(VQueryClient, VDocumentId, VLinkToken),
    })
    VSocket.MOpen()
    return () => VSocket.MClose()
  }, [VDocumentId, VLinkToken, VEnabled, VQueryClient])

  return { users: VUsers }
}

/**
 * Asks by REST what the refused socket cannot tell. When the answer is that the person has no
 * access, the page's own query is refetched, so the page shows its state for it. Only then: while
 * the API is down, the page has nothing new to learn.
 */
async function FCanRetry(
  VQueryClient: QueryClient,
  VDocumentId: string,
  VLinkToken?: string,
): Promise<boolean> {
  try {
    await FGetDocument(VDocumentId, VLinkToken)
    return true
  } catch (VError) {
    if (!FIsAccessError(VError)) return true
    const VQueryKey = VDocumentKeys.detail(VDocumentId, VLinkToken)
    await VQueryClient.refetchQueries({ queryKey: VQueryKey, exact: true })
    return !FIsAccessError(VQueryClient.getQueryState(VQueryKey)?.error)
  }
}
