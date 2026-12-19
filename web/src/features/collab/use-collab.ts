import type { TDocumentResponse, TDocumentRole, TPresenceUser } from '@cowrite/contracts'
import { FHasMinRole } from '@cowrite/contracts'
import { type QueryClient, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import type { Awareness } from 'y-protocols/awareness'
import type { Doc } from 'yjs'
import { VDocumentKeys } from '@/features/documents/document-queries'
import { FGetDocument } from '@/features/documents/documents-api'
import { FIsAccessError } from '@/features/documents/documents-error'
import { VRoleLabels } from '@/features/sharing/share-roles'
import { FAwareness } from './awareness'
import { CCollabSocket } from './collab-socket'
import { CPendingEdits, FWarnBeforeUnload } from './pending-edits'
import { FSync } from './sync'

/** What the page shows about the connection. */
export type TConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'offline'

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
  const [VSession, FSetSession] = useState<{ doc: Doc; awareness: Awareness }>()
  const [VState, FSetState] = useState<TConnectionState>('connecting')
  const [VFailed, FSetFailed] = useState(false)
  const [VConnected, FSetConnected] = useState(false)
  const VRetry = useRef<() => void>(() => {})

  const [VRevoked, FSetRevoked] = useState(false)
  const [VUsers, FSetUsers] = useState<TPresenceUser[]>([])

  useEffect(() => {
    if (!VEnabled || VRevoked) return
    return FConnectCollab(
      { documentId: VDocumentId, linkToken: VLinkToken, queryClient: VQueryClient },
      {
        session: FSetSession,
        state: FSetState,
        failed: FSetFailed,
        connected: FSetConnected,
        revoked: () => FSetRevoked(true),
        users: FSetUsers,
        retry: (VRetryNow) => {
          VRetry.current = VRetryNow
        },
      },
    )
  }, [VDocumentId, VLinkToken, VEnabled, VQueryClient, VRevoked])

  return {
    users: VUsers,
    revoked: VRevoked,
    connection: VState,
    sync: {
      doc: VSession?.doc,
      awareness: VSession?.awareness,
      connected: VConnected,
      failed: VFailed,
      retry: () => VRetry.current(),
    },
  }
}

interface ICollabTarget {
  documentId: string
  linkToken?: string
  queryClient: QueryClient
}

/** Where the connection reports what the page shows. */
interface ICollabReport {
  session: (VSession: { doc: Doc; awareness: Awareness } | undefined) => void
  state: (VState: TConnectionState) => void
  failed: (VFailed: boolean) => void
  connected: (VConnected: boolean) => void
  revoked: () => void
  users: (VUsers: TPresenceUser[]) => void
  retry: (VRetryNow: () => void) => void
}

/** How long the content may take to arrive before the page offers to try again. */
const VLoadTimeoutMs = 10_000

/**
 * Opens the document's socket with its content and cursors, and reports to the page. Returns the
 * function that closes it, after sending what is still queued.
 */
function FConnectCollab(VTarget: ICollabTarget, VReport: ICollabReport): () => void {
  const { documentId: VDocumentId, linkToken: VLinkToken, queryClient: VQueryClient } = VTarget
  let VEditable = false
  let VDirty = false
  let VHasConnected = false
  const VPending = new CPendingEdits()
  const FSend = (VFrame: Uint8Array, VLocalEdit = false) => {
    if (VLocalEdit) {
      if (!VEditable) return
      VDirty = true
    }
    VPending.MRecord(VFrame, VLocalEdit, VSocket.MSend(VFrame))
  }
  const VCursorChannel = { send: (VFrame: Uint8Array) => VSocket.MSend(VFrame) }
  let VSync = FSync(FSend)
  let VCursors = FAwareness(VSync.doc, VCursorChannel.send)
  let VTimer: ReturnType<typeof setTimeout> | undefined
  const FWatchLoad = () => {
    VReport.failed(false)
    clearTimeout(VTimer)
    VTimer = setTimeout(() => VReport.failed(true), VLoadTimeoutMs)
  }
  VReport.session(undefined)
  VReport.state('connecting')
  FWatchLoad()
  const VSocket: CCollabSocket = new CCollabSocket({
    documentId: VDocumentId,
    linkToken: VLinkToken,
    onBinary: (VFrame) => {
      if (VCursors.receive(VFrame) || !VSync.receive(VFrame, VEditable)) return
      clearTimeout(VTimer)
      VHasConnected = true
      VReport.failed(false)
      VReport.session({ doc: VSync.doc, awareness: VCursors.awareness })
      VReport.connected(true)
      VReport.state('connected')
    },
    onRevoked: VReport.revoked,
    onRateLimited: FWarnRateLimited,
    onRole: (VRole) => {
      const VNext = FHasMinRole(VRole, 'editor')
      if (VEditable && !VNext) {
        VCursors.destroy()
        VSync.destroy()
        VSync = FSync(FSend)
        VCursors = FAwareness(VSync.doc, VCursorChannel.send)
        VReport.session(undefined)
        FWatchLoad()
        // A new connection: the server lets each one control a single cursor, and the new
        // document has another client id.
        VSocket.MReconnect()
      }
      VEditable = VNext
      FUpdateRole(VTarget, VRole)
    },
    onPresence: VReport.users,
    onStatus: (VStatus) => {
      if (VStatus === 'connected') {
        VSync.start()
        VCursors.announce()
        return
      }
      VReport.users([])
      VReport.connected(false)
      VCursors.clearOthers()
      if (VStatus === 'offline') VReport.state('offline')
      else if (VStatus !== 'closed') VReport.state(VHasConnected ? 'reconnecting' : 'connecting')
    },
    canRetry: () => FCanRetry(VQueryClient, VDocumentId, VLinkToken),
  })
  VReport.retry(() => {
    FWatchLoad()
    VSocket.MReconnect()
  })
  VSocket.MOpen()
  const FStopWarning = FWarnBeforeUnload(() => {
    VSync.flush()
    return VPending.MHasUnsent() || VSocket.MBufferedAmount() > 0
  })
  return () => {
    FStopWarning()
    clearTimeout(VTimer)
    // The last batch of edits and the cursor's removal go before the socket closes.
    VSync.flush()
    VCursors.destroy()
    VSocket.MClose()
    VSync.destroy()
    if (VDirty) void VQueryClient.invalidateQueries({ queryKey: VDocumentKeys.lists() })
  }
}

function FWarnRateLimited() {
  toast.warning('Sua conexão foi limitada por excesso de mensagens.', {
    description: 'Reconectando em alguns segundos. Suas edições não se perdem.',
  })
}

/** Puts the role the server sent in the page's query, and tells the person when it changed. */
function FUpdateRole(VTarget: ICollabTarget, VRole: TDocumentRole) {
  const VKey = VDocumentKeys.detail(VTarget.documentId, VTarget.linkToken)
  const VCurrent = VTarget.queryClient.getQueryData<TDocumentResponse>(VKey)
  if (!VCurrent || VCurrent.role === VRole) return
  void VTarget.queryClient.cancelQueries({ queryKey: VKey, exact: true })
  VTarget.queryClient.setQueryData(VKey, { ...VCurrent, role: VRole })
  toast.success(`Seu papel mudou para ${VRoleLabels[VRole]}.`)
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
