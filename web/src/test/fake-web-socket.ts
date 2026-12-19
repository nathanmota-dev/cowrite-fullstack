import { vi } from 'vitest'

function FCreateFakeSocket(VUrl: string) {
  const VTarget = new EventTarget()
  return {
    url: VUrl,
    addEventListener: VTarget.addEventListener.bind(VTarget),
    // As in a network that went away, closing fires no event.
    close: vi.fn(),
    send: vi.fn<(VFrame: Uint8Array) => void>(),
    /** The server accepted the upgrade. */
    accept: () => VTarget.dispatchEvent(new Event('open')),
    /** A message arrived: a string goes as it is, anything else as JSON. */
    receive: (VData: unknown) =>
      VTarget.dispatchEvent(
        new MessageEvent('message', {
          data:
            typeof VData === 'string' || VData instanceof ArrayBuffer
              ? VData
              : JSON.stringify(VData),
        }),
      ),
    /** The connection ended, or the attempt failed when it was never accepted. */
    lose: (VCode = 1006) => VTarget.dispatchEvent(new CloseEvent('close', { code: VCode })),
  }
}

export type TFakeSocket = ReturnType<typeof FCreateFakeSocket>

let VAll: TFakeSocket[] = []

/** Called with `new`, which returns the object it makes. */
function FFakeWebSocket(VUrl: string): TFakeSocket {
  const VSocket = FCreateFakeSocket(VUrl)
  VAll.push(VSocket)
  return VSocket
}

/**
 * Replaces the global `WebSocket` with one the test drives. Undo it with `vi.unstubAllGlobals`.
 */
export function FFakeWebSockets() {
  VAll = []
  vi.stubGlobal('WebSocket', FFakeWebSocket)
  return {
    all: VAll,
    last(): TFakeSocket {
      const VSocket = VAll.at(-1)
      if (!VSocket) throw new Error('No WebSocket was opened')
      return VSocket
    },
  }
}
