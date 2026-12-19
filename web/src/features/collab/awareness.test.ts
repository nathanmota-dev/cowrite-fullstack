import * as D from 'lib0/decoding'
import * as E from 'lib0/encoding'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Awareness, encodeAwarenessUpdate } from 'y-protocols/awareness'
import * as Y from 'yjs'
import { FAwareness, VAwarenessType } from './awareness'
import { VSendBatchMs } from './sync'

const FSend = vi.fn<(VFrame: Uint8Array) => void>()
let VCursors: ReturnType<typeof FAwareness>
let VOther: Awareness

/** The client ids of a frame the client sent. */
function FSentClients(VFrame: Uint8Array): number[] {
  const VDecoder = D.createDecoder(VFrame)
  expect(D.readVarUint(VDecoder)).toBe(VAwarenessType)
  const VUpdate = D.createDecoder(D.readVarUint8Array(VDecoder))
  const VClients: number[] = []
  for (let VCount = D.readVarUint(VUpdate); VCount > 0; VCount -= 1) {
    VClients.push(D.readVarUint(VUpdate))
    D.readVarUint(VUpdate)
    D.readVarString(VUpdate)
  }
  return VClients
}

function FFromServer(VAwareness: Awareness) {
  const VEncoder = E.createEncoder()
  E.writeVarUint(VEncoder, VAwarenessType)
  E.writeVarUint8Array(VEncoder, encodeAwarenessUpdate(VAwareness, [VAwareness.clientID]))
  return E.toUint8Array(VEncoder)
}

beforeEach(() => {
  vi.useFakeTimers()
  FSend.mockClear()
  VCursors = FAwareness(new Y.Doc(), FSend)
  VOther = new Awareness(new Y.Doc())
  VOther.setLocalState({ cursor: 1, user: { id: 'bia', name: 'Bia' } })
})
afterEach(() => {
  VCursors.destroy()
  VOther.destroy()
  vi.useRealTimers()
})

it("sends only the person's own state, never someone else's", () => {
  VCursors.receive(FFromServer(VOther))
  expect(FSend).not.toHaveBeenCalled()

  VCursors.awareness.setLocalStateField('cursor', 1)
  expect(FSend).toHaveBeenCalledOnce()
  expect(FSentClients(FSend.mock.calls[0]?.[0] ?? new Uint8Array())).toEqual([
    VCursors.awareness.clientID,
  ])
})

it('sends at most one state per batch, the latest', () => {
  for (let VIndex = 0; VIndex < 10; VIndex += 1)
    VCursors.awareness.setLocalStateField('cursor', VIndex)
  expect(FSend).toHaveBeenCalledOnce()
  vi.advanceTimersByTime(VSendBatchMs)
  expect(FSend).toHaveBeenCalledTimes(2)
  vi.advanceTimersByTime(VSendBatchMs * 4)
  expect(FSend).toHaveBeenCalledTimes(2)
})

it('ignores a frame that is not awareness', () => {
  expect(VCursors.receive(new Uint8Array([0, 0, 0]))).toBe(false)
})

it("removes the others' cursors on a drop and accepts them again on return", () => {
  VCursors.receive(FFromServer(VOther))
  expect(VCursors.awareness.getStates().has(VOther.clientID)).toBe(true)

  VCursors.clearOthers()
  expect(VCursors.awareness.getStates().has(VOther.clientID)).toBe(false)
  expect(FSend).not.toHaveBeenCalled()

  // The server sends the same state, with the same clock, after the reconnection.
  VCursors.receive(FFromServer(VOther))
  expect(VCursors.awareness.getStates().get(VOther.clientID)).toMatchObject({ cursor: 1 })
})
