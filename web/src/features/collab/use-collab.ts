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
import { FTranslate as t } from '@/i18n'
import { FAwareness } from './awareness'
import { CCollabSocket } from './collab-socket'
import { CPendingEdits, FWarnBeforeUnload } from './pending-edits'
import { FSync } from './sync'
import { CTrackedUpdates, FEncodeTrackedUpdate } from './tracked-updates'

/** What the page shows about the connection. */
export type TConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'offline'
export type TDocumentSaveState = 'saved' | 'saving' | 'unsaved' | 'unconfirmed'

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
  const [VSavePending, FSetSavePending] = useState(false)
  const [VSaveSupported, FSetSaveSupported] = useState(false)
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
        savePending: FSetSavePending,
        saveSupported: FSetSaveSupported,
        revoked: () => FSetRevoked(true),
        users: FSetUsers,
        retry: (VRetryNow) => {
          VRetry.current = VRetryNow
        },
      },
    )
  }, [VDocumentId, VLinkToken, VEnabled, VQueryClient, VRevoked])

  let VSaveState: TDocumentSaveState = 'saved'
  if (VSavePending) VSaveState = !VConnected ? 'unsaved' : VSaveSupported ? 'saving' : 'unconfirmed'

  return {
    users: VUsers,
    revoked: VRevoked,
    connection: VState,
    saveState: VSaveState,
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
  savePending: (VPending: boolean) => void
  saveSupported: (VSupported: boolean) => void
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
  let VSupportsSave = false
  let VEverSupportedSave = false
  const VPending = new CPendingEdits()
  const VTracked = new CTrackedUpdates((VId, VFrame) => {
    const VPayload = VSupportsSave ? FEncodeTrackedUpdate(VId, VFrame) : VFrame
    const VSent = VSocket.MSend(VPayload)
    VPending.MRecord(VPayload, true, VSent)
    return VSent
  })
  const FSend = (VFrame: Uint8Array, VLocalEdit = false) => {
    if (VLocalEdit) {
      if (VEditable) VTracked.MAdd(VFrame)
      return
    }
    VPending.MRecord(VFrame, false, VSocket.MSend(VFrame))
  }
  const FLocalEdit = () => {
    if (!VEditable) return
    VDirty = true
    VReport.savePending(true)
  }
  const VCursorChannel = { send: (VFrame: Uint8Array) => VSocket.MSend(VFrame) }
  let VSync = FSync(FSend, FLocalEdit)
  let VCursors = FAwareness(VSync.doc, VCursorChannel.send)
  let VTimer: ReturnType<typeof setTimeout> | undefined
  const FWatchLoad = () => {
    VReport.failed(false)
    clearTimeout(VTimer)
    VTimer = setTimeout(() => VReport.failed(true), VLoadTimeoutMs)
  }
  VReport.session(undefined)
  VReport.state('connecting')
  VReport.savePending(false)
  VReport.saveSupported(false)
  FWatchLoad()
  const VSocket: CCollabSocket = new CCollabSocket({
    documentId: VDocumentId,
    linkToken: VLinkToken,
    onBinary: (VFrame) => {
      if (VCursors.receive(VFrame)) return
      const VSynced = VSync.receive(VFrame, VEditable)
      if (VEditable && VSupportsSave && VFrame[0] === 0 && VFrame[1] === 0) VTracked.MReplay()
      if (!VSynced) return
      clearTimeout(VTimer)
      VHasConnected = true
      VReport.failed(false)
      VReport.session({ doc: VSync.doc, awareness: VCursors.awareness })
      VReport.connected(true)
      VReport.state('connected')
    },
    onRevoked: VReport.revoked,
    onRateLimited: FWarnRateLimited,
    onSaveSupport: () => {
      VSupportsSave = true
      VEverSupportedSave = true
      VReport.saveSupported(true)
    },
    onSaved: (VId) => {
      VTracked.MConfirm(VId)
      VReport.savePending(VTracked.MHasPending() || VSync.hasQueued())
    },
    onRole: (VRole) => {
      const VNext = FHasMinRole(VRole, 'editor')
      if (VEditable && !VNext) {
        VTracked.MDiscard()
        VReport.savePending(false)
        VCursors.destroy()
        VSync.destroy()
        VSync = FSync(FSend, FLocalEdit)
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
      VTracked.MStop()
      VSupportsSave = false
      VReport.saveSupported(false)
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
    return (
      VPending.MHasUnsent() ||
      (VEverSupportedSave && VTracked.MHasPending()) ||
      VSocket.MBufferedAmount() > 0
    )
  })
  return () => {
    FStopWarning()
    clearTimeout(VTimer)
    // The last batch of edits and the cursor's removal go before the socket closes.
    VTracked.MStop()
    VSync.flush()
    VCursors.destroy()
    VSocket.MClose()
    VSync.destroy()
    if (VDirty) void VQueryClient.invalidateQueries({ queryKey: VDocumentKeys.lists() })
  }
}

function FWarnRateLimited() {
  toast.warning(t('your_connection_was_rate_limited_for'), {
    description: t('reconnecting_in_a_few_seconds_your'),
  })
}

/** Puts the role the server sent in the page's query, and tells the person when it changed. */
function FUpdateRole(VTarget: ICollabTarget, VRole: TDocumentRole) {
  const VKey = VDocumentKeys.detail(VTarget.documentId, VTarget.linkToken)
  const VCurrent = VTarget.queryClient.getQueryData<TDocumentResponse>(VKey)
  if (!VCurrent || VCurrent.role === VRole) return
  void VTarget.queryClient.cancelQueries({ queryKey: VKey, exact: true })
  VTarget.queryClient.setQueryData(VKey, { ...VCurrent, role: VRole })
  toast.success(t('your_role_changed_to', { v1: t(VRoleLabels[VRole]) }))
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
