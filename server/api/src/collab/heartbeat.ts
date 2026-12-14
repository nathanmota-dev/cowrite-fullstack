import type { WebSocket } from 'ws'
import { FSendMessage } from './room'

/**
 * Every `VIntervalMs`, drops the sockets that did not answer the previous ping and pings the
 * others. Each one also gets a `heartbeat` message, because the page cannot see protocol pings
 * and needs to know that the server is still there. The traffic keeps proxies from closing an
 * idle connection.
 */
export function FStartHeartbeat(VSockets: Set<WebSocket>, VIntervalMs: number) {
  const VWaitingPong = new WeakSet<WebSocket>()

  const VTimer = setInterval(() => {
    for (const VSocket of VSockets) {
      if (VWaitingPong.has(VSocket)) {
        VSocket.terminate()
        continue
      }
      if (VSocket.readyState !== VSocket.OPEN) continue
      VWaitingPong.add(VSocket)
      VSocket.ping()
      FSendMessage({ socket: VSocket }, { type: 'heartbeat' })
    }
  }, VIntervalMs)
  // The HTTP server keeps the process alive, not this timer.
  VTimer.unref()

  return {
    watch(VSocket: WebSocket): void {
      VSocket.on('pong', () => VWaitingPong.delete(VSocket))
    },
    stop(): void {
      clearInterval(VTimer)
    },
  }
}
