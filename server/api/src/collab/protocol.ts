import * as D from 'lib0/decoding'
import * as E from 'lib0/encoding'
import * as Sync from 'y-protocols/sync'
import * as Y from 'yjs'

function FEncode(VWrite: (VEncoder: E.Encoder) => void) {
  const VEncoder = E.createEncoder()
  E.writeVarUint(VEncoder, 0)
  VWrite(VEncoder)
  return E.toUint8Array(VEncoder)
}

export function FStepOne(VDoc: Y.Doc) {
  return FEncode((VEncoder) => Sync.writeSyncStep1(VEncoder, VDoc))
}

export function FUpdate(VBytes: Uint8Array) {
  return FEncode((VEncoder) => Sync.writeUpdate(VEncoder, VBytes))
}

export function FReadSync(
  VDoc: Y.Doc,
  VFrame: Uint8Array,
  VOrigin: unknown,
  VAllow: () => boolean,
) {
  const VDecoder = D.createDecoder(VFrame)
  if (D.readVarUint(VDecoder) !== 0) throw new Error('Invalid frame')
  const VType = D.readVarUint(VDecoder)
  const VBytes = D.readVarUint8Array(VDecoder)
  if (D.hasContent(VDecoder)) throw new Error('Trailing bytes')
  if (VType === Sync.messageYjsSyncStep1)
    return FEncode((VEncoder) => Sync.writeSyncStep2(VEncoder, VDoc, VBytes))
  if (VType !== Sync.messageYjsSyncStep2 && VType !== Sync.messageYjsUpdate)
    throw new Error('Invalid sync type')
  if (VAllow()) Y.applyUpdate(VDoc, VBytes, VOrigin)
}
