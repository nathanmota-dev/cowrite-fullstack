import { VCollabCloseCodes } from '@cowrite/contracts'
import { and, eq, gt } from 'drizzle-orm'
import type { FastifyBaseLogger } from 'fastify'
import { FAdjustCollabRooms } from '../common/telemetry/metrics'
import { VDb } from '../db'
import { VSession } from '../db/schema'
import { FResolveDocumentRole } from '../documents/document-access'
import { FRedisBus } from './redis-bus'
import { CRoom, FSendMessage, type ICollabConnection } from './room'

export class CRoomRegistry {
  private readonly VRooms = new Map<string, CRoom>()
  private VBus?: ReturnType<typeof FRedisBus>
  private VTimers: NodeJS.Timeout[] = []
  private VLog?: FastifyBaseLogger
  private readonly VChecks = new WeakMap<ICollabConnection, Promise<void>>()

  MStart(VUrl: string, VLog: FastifyBaseLogger, VRevalidateMs = 60000, VTtl = 60000) {
    this.VLog = VLog
    this.VBus = FRedisBus(
      VUrl,
      VLog,
      (VId, VMessage) => {
        const VRoom = this.VRooms.get(VId)
        if (!VRoom) return
        switch (VMessage.type) {
          case 'permission':
            this.MCheckRoom(VId)
            break
          case 'request':
            this.MAnnounce(VId, VRoom)
            break
          case 'presence':
            VRoom.MReceive(VMessage.instanceId, VMessage.users)
            break
        }
      },
      () => {
        for (const [VId, VRoom] of this.VRooms) this.MOpen(VId, VRoom)
      },
    )
    this.VTimers = [
      setInterval(() => {
        for (const [VId, VRoom] of this.VRooms) this.MAnnounce(VId, VRoom)
      }, 25000),
      setInterval(
        () => {
          for (const VRoom of this.VRooms.values()) VRoom.MExpire(Date.now() - VTtl)
        },
        Math.min(1000, VTtl),
      ),
      setInterval(() => {
        for (const VId of this.VRooms.keys()) this.MCheckRoom(VId)
      }, VRevalidateMs),
    ]
    for (const VTimer of this.VTimers) VTimer.unref()
  }

  async MStop() {
    for (const VTimer of this.VTimers) clearInterval(VTimer)
    await this.VBus?.close()
  }

  MNotify(VId: string) {
    this.MCheckRoom(VId)
    this.VBus?.publish(VId, { type: 'permission' })
  }

  private MCheckRoom(VId: string) {
    for (const VConnection of this.VRooms.get(VId)?.MConnections() ?? [])
      this.MCheck(VId, VConnection)
  }

  // Serialize checks per socket so an older answer cannot undo a newer role.
  private MCheck(VId: string, VConnection: ICollabConnection) {
    const VPrevious = this.VChecks.get(VConnection) ?? Promise.resolve()
    const VCheck = VPrevious.then(async () => {
      const {
        sessionId: VSessionId,
        userId: VUserId,
        linkToken: VToken,
        socket: VSocket,
      } = VConnection
      if (VSocket.readyState !== 1) return
      const [VActive] = await VDb.select({ id: VSession.id })
        .from(VSession)
        .where(
          and(
            eq(VSession.id, VSessionId),
            eq(VSession.userId, VUserId),
            gt(VSession.expiresAt, new Date()),
          ),
        )
      const VAccess =
        VActive &&
        (await FResolveDocumentRole({ documentId: VId, userId: VUserId, linkToken: VToken }))
      if (!VAccess) VSocket.close(VCollabCloseCodes.AccessRevoked)
      else if (VAccess.role !== VConnection.role) {
        VConnection.role = VAccess.role
        FSendMessage(VConnection, { type: 'role', role: VAccess.role })
      }
    }).catch(() => {
      this.VLog?.warn('collab access check failed')
    })
    this.VChecks.set(VConnection, VCheck)
  }

  MSize() {
    return this.VRooms.size
  }

  private MAnnounce(VId: string, VRoom: CRoom) {
    this.VBus?.publish(VId, { type: 'presence', users: VRoom.MLocal() })
  }

  private MOpen(VId: string, VRoom: CRoom) {
    const VBus = this.VBus
    if (!VBus) return
    VRoom.VOpening = VBus.subscribe(VId).then(() => {
      if (this.VRooms.get(VId) !== VRoom) return
      this.MAnnounce(VId, VRoom)
      VBus.publish(VId, { type: 'request' })
      this.MCheckRoom(VId)
    })
  }

  MJoin(VId: string, VConnection: ICollabConnection) {
    const VExisting = this.VRooms.get(VId)
    const VRoom = VExisting ?? new CRoom()
    if (!VExisting) {
      this.VRooms.set(VId, VRoom)
      FAdjustCollabRooms(1)
      this.MOpen(VId, VRoom)
    }
    VRoom.MJoin(VConnection)
    if (VExisting && this.VBus)
      void VRoom.VOpening.then(() => {
        if (this.VRooms.get(VId) === VRoom) {
          this.MAnnounce(VId, VRoom)
          this.MCheck(VId, VConnection)
        }
      })
  }

  MLeave(VId: string, VConnection: ICollabConnection) {
    const VRoom = this.VRooms.get(VId)
    if (!VRoom) return
    VRoom.MLeave(VConnection)
    this.MAnnounce(VId, VRoom)
    if (!VRoom.MIsEmpty()) return
    this.VRooms.delete(VId)
    this.VBus?.unsubscribe(VId)
    FAdjustCollabRooms(-1)
  }
}
