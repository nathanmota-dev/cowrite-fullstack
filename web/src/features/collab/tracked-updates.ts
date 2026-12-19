import { VCollabTrackedUpdateFrame } from '@cowrite/contracts'
import * as E from 'lib0/encoding'
import { VSendBatchMs } from './sync'

export function FEncodeTrackedUpdate(VId: number, VFrame: Uint8Array) {
  const VEncoder = E.createEncoder()
  E.writeVarUint(VEncoder, VCollabTrackedUpdateFrame)
  E.writeVarUint(VEncoder, VId)
  // Keep the length-prefixed update from the Yjs sync/update frame.
  E.writeUint8Array(VEncoder, VFrame.subarray(2))
  return E.toUint8Array(VEncoder)
}

/** Keeps local batches until the server confirms their write. */
export class CTrackedUpdates {
  private readonly VPending = new Map<number, Uint8Array>()
  private VLastId = 0
  private VReplayTimer?: ReturnType<typeof setTimeout>

  constructor(private readonly VSend: (VId: number, VFrame: Uint8Array) => boolean) {}

  MAdd(VFrame: Uint8Array) {
    const VId = ++this.VLastId
    this.VPending.set(VId, VFrame)
    if (this.VReplayTimer === undefined) this.VSend(VId, VFrame)
  }

  MConfirm(VId: number) {
    this.VPending.delete(VId)
  }

  MHasPending() {
    return this.VPending.size !== 0
  }

  /** Replays unconfirmed batches at the same pace as live updates. New edits join the queue. */
  MReplay() {
    this.MStop()
    if (!this.MHasPending()) return
    const VEntries = this.VPending.entries()
    const FNext = () => {
      this.VReplayTimer = undefined
      const VEntry = VEntries.next()
      if (!VEntry.done && this.VSend(...VEntry.value))
        this.VReplayTimer = setTimeout(FNext, VSendBatchMs)
    }
    this.VReplayTimer = setTimeout(FNext, VSendBatchMs)
  }

  MStop() {
    clearTimeout(this.VReplayTimer)
    this.VReplayTimer = undefined
  }

  MDiscard() {
    this.MStop()
    this.VPending.clear()
  }
}
