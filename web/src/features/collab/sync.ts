import * as D from 'lib0/decoding'
import * as E from 'lib0/encoding'
import * as Sync from 'y-protocols/sync'
import * as Y from 'yjs'

function FEncoder() {
  const VEncoder = E.createEncoder()
  E.writeVarUint(VEncoder, 0)
  return VEncoder
}

export function FSync(VSend: (VFrame: Uint8Array, VLocalEdit?: boolean) => void) {
  const VDoc = new Y.Doc()
  VDoc.on('update', (VUpdate: Uint8Array, VOrigin: unknown) => {
    if (VOrigin === VSend) return
    const VEncoder = FEncoder()
    Sync.writeUpdate(VEncoder, VUpdate)
    VSend(E.toUint8Array(VEncoder), true)
  })
  return {
    doc: VDoc,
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
  }
}
