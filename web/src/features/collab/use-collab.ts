import type { TDocumentResponse, TPresenceUser } from '@cowrite/contracts'
import { FHasMinRole } from '@cowrite/contracts'
import { type QueryClient, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import type { Doc } from 'yjs'
import { VDocumentKeys } from '@/features/documents/document-queries'
import { FGetDocument } from '@/features/documents/documents-api'
import { FIsAccessError } from '@/features/documents/documents-error'
import { VRoleLabels } from '@/features/sharing/share-roles'
import { CCollabSocket } from './collab-socket'
import { FSync } from './sync'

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
  const [VDoc, FSetDoc] = useState<Doc>()
  const [VFailed, FSetFailed] = useState(false)
  const [VConnected, FSetConnected] = useState(false)
  const VRetry = useRef<() => void>(() => {})

  const [VRevoked, FSetRevoked] = useState(false)
  const [VUsers, FSetUsers] = useState<TPresenceUser[]>([])

  useEffect(() => {
    if (!VEnabled || VRevoked) return

    let VEditable = false
    let VDirty = false
    const FSend = (VFrame: Uint8Array, VLocalEdit = false) => {
      if (VLocalEdit) {
        if (!VEditable) return
        VDirty = true
      }
      VSocket.MSend(VFrame)
    }
    let VSync = FSync(FSend)
    FSetFailed(false)
    FSetDoc(undefined)
    let VTimer = setTimeout(() => FSetFailed(true), 10000)
    const VSocket: CCollabSocket = new CCollabSocket({
      onBinary: (VFrame) => {
        if (VSync.receive(VFrame, VEditable)) {
          clearTimeout(VTimer)
          FSetFailed(false)
          FSetDoc(VSync.doc)
          FSetConnected(true)
        }
      },
      documentId: VDocumentId,
      linkToken: VLinkToken,
      onRevoked: () => {
        FSetRevoked(true)
      },
      onRole: (VRole) => {
        const VNext = FHasMinRole(VRole, 'editor')
        if (VEditable && !VNext) {
          VSync.doc.destroy()
          VSync = FSync(FSend)
          FSetDoc(undefined)
          clearTimeout(VTimer)
          VTimer = setTimeout(() => FSetFailed(true), 10000)
          VSync.start()
        }
        VEditable = VNext
        const VKey = VDocumentKeys.detail(VDocumentId, VLinkToken)
        const VCurrent = VQueryClient.getQueryData<TDocumentResponse>(VKey)
        if (!VCurrent || VCurrent.role === VRole) return
        void VQueryClient.cancelQueries({ queryKey: VKey, exact: true })
        VQueryClient.setQueryData(VKey, { ...VCurrent, role: VRole })
        toast.success(`Seu papel mudou para ${VRoleLabels[VRole]}.`)
      },
      onPresence: FSetUsers,
      onStatus: (VStatus) => {
        if (VStatus === 'connected') VSync.start()
        else {
          FSetUsers([])
          FSetConnected(false)
        }
      },
      canRetry: () => FCanRetry(VQueryClient, VDocumentId, VLinkToken),
    })
    VRetry.current = () => {
      FSetFailed(false)
      clearTimeout(VTimer)
      VTimer = setTimeout(() => FSetFailed(true), 10000)
      VSocket.MReconnect()
    }
    VSocket.MOpen()
    return () => {
      clearTimeout(VTimer)
      VSocket.MClose()
      VSync.doc.destroy()
      if (VDirty) void VQueryClient.invalidateQueries({ queryKey: VDocumentKeys.lists() })
    }
  }, [VDocumentId, VLinkToken, VEnabled, VQueryClient, VRevoked])

  return {
    users: VUsers,
    revoked: VRevoked,
    sync: { doc: VDoc, connected: VConnected, failed: VFailed, retry: () => VRetry.current() },
  }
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
