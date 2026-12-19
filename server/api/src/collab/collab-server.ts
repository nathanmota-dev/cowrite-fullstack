import { randomUUID } from 'node:crypto'
import type { IncomingMessage } from 'node:http'
import type { Duplex } from 'node:stream'
import { VCollabCloseCodes } from '@cowrite/contracts'
import type { FastifyInstance } from 'fastify'
import fp from 'fastify-plugin'
import { type WebSocket, WebSocketServer } from 'ws'
import {
  FAdjustCollabConnections,
  FCountRateLimitClosed,
  FCountRateLimited,
} from '../common/telemetry/metrics'
import { FExtractPathname, FRedactSensitiveUrl } from '../common/telemetry/route-normalizer'
import { FWithSpan } from '../common/telemetry/spans'
import { VEnv } from '../config/env'
import { FAuthorizeUpgrade, FRefuseUpgrade, type ICollabIdentity } from './collab-upgrade'
import { FStartHeartbeat } from './heartbeat'
import { VPermissionContext } from './permission-context'
import { FFrameKind, FStepOne } from './protocol'
import { CConnectionRateLimit, type IRateLimitOptions } from './rate-limit'
import { FSendMessage, type ICollabConnection } from './room'
import { CRoomRegistry } from './room-registry'

export const VCollabMaxPayloadBytes = 1024 * 1024

/** Close code "going away": the instance is stopping and the client should reconnect. */
const VGoingAwayCode = 1001

export interface ICollabOptions {
  /** Time between pings. A client that misses one is dropped on the next. */
  heartbeatIntervalMs?: number
  /** How long a shutdown waits for the clients to close before it cuts them. */
  closeTimeoutMs?: number
  redisUrl?: string
  revalidateMs?: number
  presenceTtlMs?: number
  rooms?: CRoomRegistry
  /** Per-connection limits; the defaults are the constants in `rate-limit.ts`. */
  rateLimit?: IRateLimitOptions
}

/**
 * Collaboration server: one WebSocket per open document at `/collab/:documentId`, on the same
 * HTTP server as the API.
 */
async function FCollabPlugin(VApp: FastifyInstance, VOptions: ICollabOptions) {
  const VHeartbeatIntervalMs = VOptions.heartbeatIntervalMs ?? 25_000
  const VCloseTimeoutMs = VOptions.closeTimeoutMs ?? 5_000
  const VRooms = VOptions.rooms ?? new CRoomRegistry()
  const VRedisUrl = VEnv.COLLAB_REDIS_ENABLED ? (VOptions.redisUrl ?? VEnv.REDIS_URL) : undefined
  VRooms.MStart(VRedisUrl, VApp.log, VOptions.revalidateMs, VOptions.presenceTtlMs)
  VApp.addHook('onRequest', (_VRequest, _VReply, VDone) =>
    VPermissionContext.run((VId) => VRooms.MNotify(VId), VDone),
  )

  const VServer = new WebSocketServer({ noServer: true, maxPayload: VCollabMaxPayloadBytes })
  const VHeartbeat = FStartHeartbeat(VServer.clients, VHeartbeatIntervalMs)
  let VIsClosing = false

  async function FUpgrade(VRequest: IncomingMessage, VSocket: Duplex, VHead: Buffer) {
    // The outcome starts as the one of a check that throws; every other end overwrites it.
    const VAttributes = { 'cowrite.collab.outcome': 'UnexpectedError' }
    await FWithSpan('collab.upgrade', VAttributes, async (VSpan) => {
      const FSetOutcome = (VOutcome: string) =>
        VSpan.setAttribute('cowrite.collab.outcome', VOutcome)

      const { identity: VIdentity, refusal: VRefusal } = await FAuthorizeUpgrade(VRequest)

      // The checks take a while: the client may have left meanwhile.
      if (VSocket.destroyed || !VSocket.readable || !VSocket.writable) {
        FSetOutcome('ClientGone')
        VSocket.destroy()
        return
      }

      if (VRefusal || VIsClosing) {
        const VReason = VRefusal ?? 'ShuttingDown'
        FSetOutcome(VReason)
        VApp.log.info(
          { reason: VReason, path: FRedactSensitiveUrl(FExtractPathname(VRequest.url ?? '')) },
          'collab connection refused',
        )
        FRefuseUpgrade(VSocket, VReason)
        return
      }

      VSpan.setAttributes({
        'cowrite.document.id': VIdentity.documentId,
        'cowrite.document.role': VIdentity.role,
        'cowrite.document.via_link': Boolean(VIdentity.linkToken),
        'cowrite.user.id': VIdentity.userId,
        'cowrite.user.is_anonymous': VIdentity.isAnonymous,
      })
      // `ws` answers a malformed handshake by itself, without calling back.
      FSetOutcome('InvalidHandshake')
      VServer.handleUpgrade(VRequest, VSocket, VHead, (VWebSocket) => {
        FSetOutcome('Accepted')
        FOpenConnection(VApp, VRooms, VHeartbeat, VWebSocket, VIdentity, VOptions.rateLimit)
      })
    })
  }

  VApp.server.on('upgrade', (VRequest: IncomingMessage, VSocket: Duplex, VHead: Buffer) => {
    // Without a listener, a connection reset during the checks would take the process down.
    VSocket.on('error', () => VSocket.destroy())

    FUpgrade(VRequest, VSocket, VHead).catch((VError: unknown) => {
      VApp.log.error({ err: VError }, 'collab upgrade failed')
      FRefuseUpgrade(VSocket, 'UnexpectedError')
    })
  })

  // Not `onClose`: it only runs after the HTTP server closes, and an open socket prevents that.
  VApp.addHook('preClose', async () => {
    VIsClosing = true
    VHeartbeat.stop()
    for (const VSocket of VServer.clients) VSocket.close(VGoingAwayCode)

    const VCutTimer = setTimeout(() => {
      for (const VSocket of VServer.clients) VSocket.terminate()
    }, VCloseTimeoutMs)
    await new Promise<void>((VResolve) => VServer.close(() => VResolve()))
    clearTimeout(VCutTimer)
    await VRooms.MStop()
  })
}

export const FRegisterCollab = fp(FCollabPlugin, { name: 'collab' })

function FOpenConnection(
  VApp: FastifyInstance,
  VRooms: CRoomRegistry,
  VHeartbeat: ReturnType<typeof FStartHeartbeat>,
  VSocket: WebSocket,
  VIdentity: ICollabIdentity,
  VRateLimitOptions?: IRateLimitOptions,
): void {
  const { documentId: VDocumentId, ...VPerson } = VIdentity
  const VConnection: ICollabConnection = {
    ...VPerson,
    connectionId: randomUUID(),
    socket: VSocket,
  }
  const VLogFields = {
    connectionId: VConnection.connectionId,
    documentId: VDocumentId,
    userId: VConnection.userId,
    role: VConnection.role,
  }

  VSocket.on('error', (VError) => {
    VApp.log.warn({ ...VLogFields, err: VError }, 'collab connection error')
  })
  VSocket.on('close', (VCode) => {
    clearTimeout(VResyncTimer)
    VRooms.MLeave(VDocumentId, VConnection)
    FAdjustCollabConnections(-1)
    VApp.log.info({ ...VLogFields, closeCode: VCode }, 'collab connection closed')
  })
  VHeartbeat.watch(VSocket)

  FAdjustCollabConnections(1)
  VApp.log.info(VLogFields, 'collab connection opened')
  FSendMessage(VConnection, { type: 'role', role: VConnection.role })
  FSendMessage(VConnection, { type: 'save-support' })
  const VRoom = VRooms.MJoin(VDocumentId, VConnection)
  const VLimit = new CConnectionRateLimit(VConnection.isAnonymous, VRateLimitOptions)
  let VResyncTimer: NodeJS.Timeout | undefined

  /**
   * A dropped update leaves the person's next ones pending in the room. Once the pace is back to
   * normal, a sync step 1 makes the client send again everything the room is missing.
   */
  function FScheduleResync() {
    if (VResyncTimer) return
    VResyncTimer = setTimeout(() => {
      VResyncTimer = undefined
      if (VSocket.readyState !== 1) return
      if (VLimit.MIsOver('sync')) FScheduleResync()
      else VSocket.send(FStepOne(VRoom.VDoc))
    }, VRateLimitOptions?.windowMs ?? 1_000)
    VResyncTimer.unref()
  }

  VSocket.pause()
  VSocket.on('message', (VData, VBinary) => {
    if (!VBinary || VSocket.readyState !== 1) return
    try {
      if (!Buffer.isBuffer(VData)) throw new Error('Invalid binary frame')
      const VKind = FFrameKind(VData)
      const VVerdict = VLimit.MCheck(VKind)
      if (VVerdict === 'close') {
        FCountRateLimitClosed()
        VApp.log.warn({ ...VLogFields, kind: VKind }, 'collab connection rate limited')
        VSocket.close(VCollabCloseCodes.RateLimited)
        return
      }
      if (VVerdict === 'drop') {
        FCountRateLimited(VKind)
        if (VKind === 'sync') FScheduleResync()
        return
      }
      if (VKind === 'awareness') {
        VRoom.MReadAwareness(VData, VConnection)
        return
      }
      const VReply = VRoom.MRead(VData, VConnection)
      if (VReply) VSocket.send(VReply)
    } catch {
      VSocket.close(1007)
    }
  })
  void VRoom.VOpening.then(() => VSocket.resume())
}
