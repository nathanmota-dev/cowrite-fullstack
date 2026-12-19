import {
  type TDocumentRole,
  type TPresenceUser,
  VCollabCloseCodes,
  VCollabServerMessageSchema,
} from '@cowrite/contracts'
import { VEnv } from '@/env'

/** `reconnecting`: the connection was lost and another attempt is coming. `closed`: for good. */
export type TCollabStatus = 'connecting' | 'connected' | 'reconnecting' | 'closed'

export const VMinRetryDelayMs = 1_000
export const VMaxRetryDelayMs = 30_000
/** Over two server heartbeats (25 s): without any message for this long, the server is gone. */
export const VSilenceTimeoutMs = 60_000

interface ICollabSocketOptions {
  documentId: string
  linkToken?: string
  onBinary?: (VFrame: Uint8Array) => void
  onStatus: (VStatus: TCollabStatus) => void
  onRevoked?: () => void
  onRole?: (VRole: TDocumentRole) => void
  onPresence: (VUsers: TPresenceUser[]) => void
  /**
   * Asked when an attempt fails before it opens, because the browser hides why: no access and no
   * server look the same. `false` stops the attempts. Must not reject.
   */
  canRetry: () => Promise<boolean>
}

/** Address of a document's socket, on the same host as the API. */
export function FCollabUrl(VDocumentId: string, VLinkToken?: string): string {
  const VQuery = VLinkToken ? `?link=${encodeURIComponent(VLinkToken)}` : ''
  return `${VEnv.VITE_API_URL.replace(/^http/, 'ws')}/collab/${VDocumentId}${VQuery}`
}

/**
 * Wait before a retry: doubles with each failure in a row, up to 30 s. Half of it is random, so
 * the clients of an instance that stopped do not all come back at once.
 */
export function FRetryDelay(VFailures: number): number {
  const VBase = Math.min(VMaxRetryDelayMs, VMinRetryDelayMs * 2 ** VFailures)
  return VBase / 2 + (Math.random() * VBase) / 2
}

/**
 * Connection to a document's room, which reconnects on its own until `MClose`. An instance lives
 * once: after it is closed, create another.
 */
export class CCollabSocket {
  private readonly VOptions: ICollabSocketOptions
  private readonly VListeners = new AbortController()
  private VStatus: TCollabStatus = 'connecting'
  /** The current attempt or connection; `null` while waiting for the next one. */
  private VSocket: WebSocket | null = null
  private VOffline = false
  private VFailures = 0
  private VRetryTimer: ReturnType<typeof setTimeout> | undefined
  private VSilenceTimer: ReturnType<typeof setTimeout> | undefined

  constructor(VOptions: ICollabSocketOptions) {
    this.VOptions = VOptions
  }

  MOpen(): void {
    this.VOptions.onStatus(this.VStatus)
    const VOptions = { signal: this.VListeners.signal }
    // Browsers may keep an unusable socket open until the next heartbeat.
    window.addEventListener(
      'offline',
      () => {
        this.VOffline = true
        clearTimeout(this.VRetryTimer)
        this.MDropSocket()
        this.MSetStatus('reconnecting')
      },
      VOptions,
    )
    window.addEventListener(
      'online',
      () => {
        this.VOffline = false
        this.MRetryNow()
      },
      VOptions,
    )
    this.VOffline = !navigator.onLine
    // On the next tick, so the mount that StrictMode undoes right away opens no connection.
    this.VRetryTimer = setTimeout(() => this.MConnect(), 0)
  }

  MClose(): void {
    if (this.VStatus === 'closed') return
    this.VListeners.abort()
    clearTimeout(this.VRetryTimer)
    this.MDropSocket()
    this.MSetStatus('closed')
  }

  MReconnect() {
    if (this.VStatus === 'closed') return
    this.MDropSocket()
    this.MSetStatus('reconnecting')
    this.MConnect()
  }

  MSend(VFrame: Uint8Array) {
    if (this.VStatus === 'connected') this.VSocket?.send(new Uint8Array(VFrame))
  }

  private MConnect(): void {
    clearTimeout(this.VRetryTimer)
    if (this.VOffline) {
      this.MSetStatus('reconnecting')
      return
    }
    const VSocket = new WebSocket(FCollabUrl(this.VOptions.documentId, this.VOptions.linkToken))
    this.VSocket = VSocket
    VSocket.binaryType = 'arraybuffer'
    this.MWatchSilence()

    // A dropped socket may still fire events: only the current one counts.
    const FOn = (VType: 'open' | 'close' | 'message', VHandle: (VEvent: Event) => void) =>
      VSocket.addEventListener(VType, (VEvent) => {
        if (this.VSocket === VSocket) VHandle(VEvent)
      })

    FOn('open', () => {
      this.VFailures = 0
      this.MWatchSilence()
      this.MSetStatus('connected')
    })
    FOn('message', (VEvent) => {
      this.MWatchSilence()
      this.MReceive((VEvent as MessageEvent<unknown>).data)
    })
    // `error` always comes with `close`, so this is the only end to handle.
    FOn('close', (VEvent) => {
      if ((VEvent as CloseEvent).code === VCollabCloseCodes.AccessRevoked) {
        this.MClose()
        this.VOptions.onRevoked?.()
      } else void this.MHandleLoss()
    })
  }

  private MReceive(VData: unknown): void {
    if (VData instanceof ArrayBuffer) {
      this.VOptions.onBinary?.(new Uint8Array(VData))
      return
    }
    const VMessage = VCollabServerMessageSchema.safeParse(FParseJson(VData))
    if (VMessage.success && VMessage.data.type === 'role')
      this.VOptions.onRole?.(VMessage.data.role)
    if (VMessage.success && VMessage.data.type === 'presence') {
      this.VOptions.onPresence(VMessage.data.users)
    }
  }

  private async MHandleLoss(): Promise<void> {
    const VHadOpened = this.VStatus === 'connected'
    this.MDropSocket()
    this.MSetStatus('reconnecting')

    if (!VHadOpened) {
      const VCanRetry = await this.VOptions.canRetry()
      // Meanwhile it may have been closed, or the `online` event may have started an attempt.
      if (this.VListeners.signal.aborted || this.VSocket) return
      if (!VCanRetry) {
        this.MClose()
        return
      }
    }

    clearTimeout(this.VRetryTimer)
    this.VRetryTimer = setTimeout(() => this.MConnect(), FRetryDelay(this.VFailures))
    this.VFailures += 1
  }

  private MRetryNow(): void {
    if (!this.VSocket) this.MConnect()
  }

  private MWatchSilence(): void {
    clearTimeout(this.VSilenceTimer)
    this.VSilenceTimer = setTimeout(() => void this.MHandleLoss(), VSilenceTimeoutMs)
  }

  private MDropSocket(): void {
    clearTimeout(this.VSilenceTimer)
    const VSocket = this.VSocket
    this.VSocket = null
    VSocket?.close()
  }

  private MSetStatus(VStatus: TCollabStatus): void {
    if (this.VStatus === VStatus) return
    this.VStatus = VStatus
    this.VOptions.onStatus(VStatus)
  }
}

function FParseJson(VData: unknown): unknown {
  if (typeof VData !== 'string') return undefined
  try {
    return JSON.parse(VData)
  } catch {
    return undefined
  }
}
