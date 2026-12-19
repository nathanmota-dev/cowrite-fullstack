import * as D from 'lib0/decoding'
import * as E from 'lib0/encoding'
import * as Sync from 'y-protocols/sync'
import * as Y from 'yjs'

/**
 * Local edits within this time go together in one message, so the client sends at most 20 a
 * second, well below the server's per-connection limit, even holding a key down.
 */
export const VSendBatchMs = 50

function FEncoder() {
  const VEncoder = E.createEncoder()
  E.writeVarUint(VEncoder, 0)
  return VEncoder
}

export function FSync(
  VSend: (VFrame: Uint8Array, VLocalEdit?: boolean) => void,
  VOnLocalEdit?: () => void,
) {
  const VDoc = new Y.Doc()
  let VQueued: Uint8Array[] = []
  let VTimer: ReturnType<typeof setTimeout> | undefined

  function FFlush() {
    if (VQueued.length === 0) {
      VTimer = undefined
      return
    }
    const VEncoder = FEncoder()
    Sync.writeUpdate(VEncoder, Y.mergeUpdates(VQueued))
    VQueued = []
    VSend(E.toUint8Array(VEncoder), true)
    // The next edits wait for the end of the batch.
    VTimer = setTimeout(FFlush, VSendBatchMs)
  }

  VDoc.on('update', (VUpdate: Uint8Array, VOrigin: unknown) => {
    if (VOrigin === VSend) return
    VQueued.push(VUpdate)
    VOnLocalEdit?.()
    // The first edit after a pause goes right away.
    if (VTimer === undefined) FFlush()
  })
  return {
    doc: VDoc,
    /** Local edits waiting for their batch. */
    hasQueued: () => VQueued.length > 0,
    /** Sends the queued edits now, as when the page is about to close. */
    flush() {
      clearTimeout(VTimer)
      FFlush()
    },
    start() {
      const VEncoder = FEncoder()
      Sync.writeSyncStep1(VEncoder, VDoc)
      VSend(E.toUint8Array(VEncoder))
    },
    receive(VFrame: Uint8Array, VEditable: boolean) {
      const VDecoder = D.createDecoder(VFrame)
      if (D.readVarUint(VDecoder) !== 0) return false
      const VEncoder = FEncoder()
      const VType = Sync.readSyncMessage(VDecoder, VEncoder, VDoc, VSend, (VError) => {
        throw VError
      })
      if (VType === Sync.messageYjsSyncStep1 && VEditable) VSend(E.toUint8Array(VEncoder))
      return VType === Sync.messageYjsSyncStep2
    },
    destroy() {
      clearTimeout(VTimer)
      VDoc.destroy()
    },
  }
}
