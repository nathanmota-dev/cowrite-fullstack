import { VCollabTrackedUpdateFrame, VCollabUpdateIdSchema } from '@cowrite/contracts'
import * as D from 'lib0/decoding'
import * as E from 'lib0/encoding'
import * as Sync from 'y-protocols/sync'
import * as Y from 'yjs'

/** First number of every binary frame, as in y-websocket: what the rest of the frame is. */
export const VMessageType = { Sync: 0, Awareness: 1 } as const

export type TFrameKind = 'sync' | 'awareness'

/** One client's entry in an awareness update. `state` is `null` when the client left. */
export interface IAwarenessEntry {
  clientId: number
  clock: number
  state: Record<string, unknown> | null
}

function FEncode(VType: number, VWrite: (VEncoder: E.Encoder) => void) {
  const VEncoder = E.createEncoder()
  E.writeVarUint(VEncoder, VType)
  VWrite(VEncoder)
  return E.toUint8Array(VEncoder)
}

export function FStepOne(VDoc: Y.Doc) {
  return FEncode(VMessageType.Sync, (VEncoder) => Sync.writeSyncStep1(VEncoder, VDoc))
}

export function FUpdate(VBytes: Uint8Array) {
  return FEncode(VMessageType.Sync, (VEncoder) => Sync.writeUpdate(VEncoder, VBytes))
}

export function FAwarenessFrame(VUpdate: Uint8Array) {
  return FEncode(VMessageType.Awareness, (VEncoder) => E.writeVarUint8Array(VEncoder, VUpdate))
}

/** What a frame carries, from its first number. Anything else is an invalid frame. */
export function FFrameKind(VFrame: Uint8Array): TFrameKind {
  const VType = VFrame[0]
  if (VType === VMessageType.Sync || VType === VCollabTrackedUpdateFrame) return 'sync'
  if (VType === VMessageType.Awareness) return 'awareness'
  throw new Error('Invalid frame')
}

/** Reads a client update that needs a receipt once it is stored. */
export function FReadTrackedUpdate(VFrame: Uint8Array) {
  const VDecoder = D.createDecoder(VFrame)
  if (D.readVarUint(VDecoder) !== VCollabTrackedUpdateFrame) throw new Error('Invalid frame')
  const VId = VCollabUpdateIdSchema.parse(D.readVarUint(VDecoder))
  const VUpdate = D.readVarUint8Array(VDecoder)
  if (D.hasContent(VDecoder)) throw new Error('Trailing bytes')
  return { id: VId, update: VUpdate }
}

export function FReadSync(
  VDoc: Y.Doc,
  VFrame: Uint8Array,
  VOrigin: unknown,
  VAllow: () => boolean,
) {
  const VDecoder = D.createDecoder(VFrame)
  if (D.readVarUint(VDecoder) !== VMessageType.Sync) throw new Error('Invalid frame')
  const VType = D.readVarUint(VDecoder)
  const VBytes = D.readVarUint8Array(VDecoder)
  if (D.hasContent(VDecoder)) throw new Error('Trailing bytes')
  if (VType === Sync.messageYjsSyncStep1)
    return FEncode(VMessageType.Sync, (VEncoder) => Sync.writeSyncStep2(VEncoder, VDoc, VBytes))
  if (VType !== Sync.messageYjsSyncStep2 && VType !== Sync.messageYjsUpdate)
    throw new Error('Invalid sync type')
  if (VAllow()) Y.applyUpdate(VDoc, VBytes, VOrigin)
}

/** The awareness update inside a frame of type 1. */
export function FReadAwarenessFrame(VFrame: Uint8Array): Uint8Array {
  const VDecoder = D.createDecoder(VFrame)
  if (D.readVarUint(VDecoder) !== VMessageType.Awareness) throw new Error('Invalid frame')
  const VUpdate = D.readVarUint8Array(VDecoder)
  if (D.hasContent(VDecoder)) throw new Error('Trailing bytes')
  return VUpdate
}

/**
 * The entries of an awareness update, in the y-protocols format: a count, then the client id,
 * the clock and the state as JSON of each one. A state must be an object or `null`.
 */
export function FDecodeAwareness(VUpdate: Uint8Array): IAwarenessEntry[] {
  const VDecoder = D.createDecoder(VUpdate)
  const VCount = D.readVarUint(VDecoder)
  const VEntries: IAwarenessEntry[] = []
  for (let VIndex = 0; VIndex < VCount; VIndex += 1) {
    const VClientId = D.readVarUint(VDecoder)
    const VClock = D.readVarUint(VDecoder)
    const VState: unknown = JSON.parse(D.readVarString(VDecoder))
    if (VState !== null && (typeof VState !== 'object' || Array.isArray(VState)))
      throw new Error('Invalid awareness state')
    VEntries.push({
      clientId: VClientId,
      clock: VClock,
      state: VState as IAwarenessEntry['state'],
    })
  }
  if (D.hasContent(VDecoder)) throw new Error('Trailing bytes')
  return VEntries
}

export function FEncodeAwareness(VEntries: IAwarenessEntry[]): Uint8Array {
  const VEncoder = E.createEncoder()
  E.writeVarUint(VEncoder, VEntries.length)
  for (const VEntry of VEntries) {
    E.writeVarUint(VEncoder, VEntry.clientId)
    E.writeVarUint(VEncoder, VEntry.clock)
    E.writeVarString(VEncoder, JSON.stringify(VEntry.state))
  }
  return E.toUint8Array(VEncoder)
}
