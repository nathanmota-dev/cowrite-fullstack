import * as D from 'lib0/decoding'
import * as E from 'lib0/encoding'
import {
  Awareness,
  applyAwarenessUpdate,
  encodeAwarenessUpdate,
  removeAwarenessStates,
} from 'y-protocols/awareness'
import type { Doc } from 'yjs'
import { VSendBatchMs } from './sync'

/** First number of an awareness frame, after the 0 of sync. */
export const VAwarenessType = 1

/** Origin of the changes that came from the server. */
const VRemote = Symbol('remote')

/**
 * The cursors of a document: the person's own, sent to the server, and the others', received
 * from it. Only the own state is ever sent, at most once per batch; the server adds the name.
 */
export function FAwareness(VDoc: Doc, VSend: (VFrame: Uint8Array) => unknown) {
  const VAwareness = new Awareness(VDoc)
  let VTimer: ReturnType<typeof setTimeout> | undefined
  let VQueued = false

  function FFlush() {
    if (!VQueued) {
      VTimer = undefined
      return
    }
    VQueued = false
    const VEncoder = E.createEncoder()
    E.writeVarUint(VEncoder, VAwarenessType)
    E.writeVarUint8Array(VEncoder, encodeAwarenessUpdate(VAwareness, [VAwareness.clientID]))
    VSend(E.toUint8Array(VEncoder))
    VTimer = setTimeout(FFlush, VSendBatchMs)
  }

  function FQueue() {
    VQueued = true
    if (VTimer === undefined) FFlush()
  }

  VAwareness.on(
    'update',
    (VChanges: { added: number[]; updated: number[]; removed: number[] }, VOrigin: unknown) => {
      const VChanged = [...VChanges.added, ...VChanges.updated, ...VChanges.removed]
      if (VOrigin !== VRemote && VChanged.includes(VAwareness.clientID)) FQueue()
    },
  )

  return {
    awareness: VAwareness,
    /** Applies a frame of type 1; `false` for any other frame. */
    receive(VFrame: Uint8Array) {
      const VDecoder = D.createDecoder(VFrame)
      if (D.readVarUint(VDecoder) !== VAwarenessType) return false
      applyAwarenessUpdate(VAwareness, D.readVarUint8Array(VDecoder), VRemote)
      return true
    },
    /** Sends the own state again, for a server that just (re)connected. */
    announce: FQueue,
    /**
     * Removes the others' cursors when the connection drops: nobody knows where they are now.
     * Their clocks are forgotten too, so the states the server sends on return are accepted.
     */
    clearOthers() {
      const VOthers = [...VAwareness.getStates().keys()].filter(
        (VId) => VId !== VAwareness.clientID,
      )
      removeAwarenessStates(VAwareness, VOthers, VRemote)
      for (const VId of VOthers) VAwareness.meta.delete(VId)
    },
    /** Tells the others that the cursor is gone, if still connected, and stops. */
    destroy() {
      VAwareness.destroy()
      clearTimeout(VTimer)
    },
  }
}
