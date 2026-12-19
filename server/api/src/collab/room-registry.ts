import { VCollabCloseCodes } from '@cowrite/contracts'
import { and, eq, gt } from 'drizzle-orm'
import type { FastifyBaseLogger } from 'fastify'
import { FAdjustCollabRooms } from '../common/telemetry/metrics'
import { VDb } from '../db'
import { VSession } from '../db/schema'
import { FResolveDocumentRole } from '../documents/document-access'
import { CUpdateBuffer, FLoadDocument } from './persistence'
import { FAwarenessFrame, FStepOne } from './protocol'
import { FRedisBus } from './redis-bus'
import { CRoom, FSendMessage, type ICollabConnection } from './room'

export class CRoomRegistry {
  private readonly VRooms = new Map<string, CRoom>()
  private VBus?: ReturnType<typeof FRedisBus>
  private VTimers: NodeJS.Timeout[] = []
  private VLog?: FastifyBaseLogger
  private readonly VChecks = new WeakMap<ICollabConnection, Promise<void>>()

  constructor(private readonly VIdleMs = 30000) {}

  MStart(VUrl: string | undefined, VLog: FastifyBaseLogger, VRevalidateMs = 60000, VTtl = 60000) {
    this.VLog = VLog
    if (VUrl) this.MStartRedis(VUrl, VLog, VTtl)
    this.VTimers.push(
      setInterval(() => {
        for (const VRoom of this.VRooms.values()) if (!VRoom.MIsEmpty()) void this.MReconcile(VRoom)
      }, 60000),
      setInterval(() => {
        for (const VId of this.VRooms.keys()) this.MCheckRoom(VId)
      }, VRevalidateMs),
    )
    for (const VTimer of this.VTimers) VTimer.unref()
  }

  private MStartRedis(VUrl: string, VLog: FastifyBaseLogger, VTtl: number) {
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
          case 'sync':
            void VRoom.VOpening.then(() => {
              if (this.VRooms.get(VId) !== VRoom) return
              const VReply = VRoom.MRead(Buffer.from(VMessage.frame, 'base64'), null)
              if (VReply) this.MPublish(VId, VReply)
            }).catch(() => VLog.warn('invalid Redis sync frame'))
            break
          case 'request':
            // Ask for the reconnecting peer's offline edits too.
            void VRoom.VOpening.then(() => this.MPublish(VId, FStepOne(VRoom.VDoc)))

            this.MAnnounce(VId, VRoom)
            this.MAnnounceCursors(VId, VRoom)
            break
          case 'awareness':
            try {
              VRoom.MReceiveAwareness(Buffer.from(VMessage.update, 'base64'))
            } catch {
              VLog.warn('invalid Redis awareness update')
            }
            break
          case 'presence':
            VRoom.MReceive(VMessage.instanceId, VMessage.users)
            break
        }
      },
      () => {
        for (const [VId, VRoom] of this.VRooms) void this.MRefresh(VId, VRoom)
      },
    )
    this.VTimers.push(
      setInterval(() => {
        for (const [VId, VRoom] of this.VRooms) this.MAnnounce(VId, VRoom)
      }, 25000),
      setInterval(
        () => {
          for (const VRoom of this.VRooms.values()) VRoom.MExpire(Date.now() - VTtl)
        },
        Math.min(1000, VTtl),
      ),
    )
  }

  async MStop() {
    for (const VTimer of this.VTimers) clearInterval(VTimer)
    await Promise.all(
      [...this.VRooms].map(async ([VId, VRoom]) => {
        clearTimeout(VRoom.VIdle)
        if (!(await this.MReconcile(VRoom)))
          throw new Error('Unable to persist room before shutdown')
        this.MRemove(VId, VRoom)
      }),
    )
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

  /** The cursors of this instance's connections, for the instances that just opened the room. */
  private MAnnounceCursors(VId: string, VRoom: CRoom) {
    const VUpdate = VRoom.MAwarenessUpdate(true)
    if (VUpdate) this.MPublishAwareness(VId, VUpdate)
  }

  private MPublishAwareness(VId: string, VUpdate: Uint8Array) {
    this.VBus?.publish(VId, { type: 'awareness', update: Buffer.from(VUpdate).toString('base64') })
  }

  private MPublish(VId: string, VFrame: Uint8Array) {
    this.VBus?.publish(VId, { type: 'sync', frame: Buffer.from(VFrame).toString('base64') })
  }

  private async MRefresh(VId: string, VRoom: CRoom) {
    await this.VBus?.subscribe(VId)
    await VRoom.VOpening
    if (this.VRooms.get(VId) !== VRoom) return
    this.MAnnounce(VId, VRoom)
    this.MAnnounceCursors(VId, VRoom)
    this.VBus?.publish(VId, { type: 'request' })
    this.MPublish(VId, FStepOne(VRoom.VDoc))
    this.MCheckRoom(VId)
  }

  private async MOpen(VId: string, VRoom: CRoom) {
    try {
      await this.VBus?.subscribe(VId)
      const VDoc = await FLoadDocument(VId)
      VRoom.VDoc.destroy()
      VRoom.VDoc = VDoc
      VRoom.MBind((VFrame) => this.MPublish(VId, VFrame))
    } catch {
      this.VLog?.warn('collab load failed')
      for (const VConnection of VRoom.MConnections()) VConnection.socket.close(1011)
      this.MRemove(VId, VRoom)
    }
  }

  MJoin(VId: string, VConnection: ICollabConnection) {
    let VRoom = this.VRooms.get(VId)
    if (!VRoom) {
      VRoom = new CRoom()
      VRoom.VPublishAwareness = (VUpdate) => this.MPublishAwareness(VId, VUpdate)
      this.VRooms.set(VId, VRoom)
      FAdjustCollabRooms(1)
      if (this.VLog) {
        VRoom.VBuffer = new CUpdateBuffer(VId, this.VLog)
        VRoom.VOpening = this.MOpen(VId, VRoom)
      }
      if (this.VBus) {
        const VNew = VRoom
        void VRoom.VOpening.then(() => {
          if (this.VRooms.get(VId) !== VNew) return
          this.VBus?.publish(VId, { type: 'request' })
          this.MPublish(VId, FStepOne(VNew.VDoc))
        })
      }
    }
    clearTimeout(VRoom.VIdle)
    VRoom.MJoin(VConnection)
    const VCurrent = VRoom
    if (VCurrent.VBuffer)
      void VRoom.VOpening.then(() => {
        if (this.VRooms.get(VId) !== VCurrent || VConnection.socket.readyState !== 1) return
        this.MAnnounce(VId, VCurrent)
        this.MCheck(VId, VConnection)
        VConnection.socket.send(FStepOne(VCurrent.VDoc))
        const VCursors = VCurrent.MAwarenessUpdate()
        if (VCursors) VConnection.socket.send(FAwarenessFrame(VCursors))
      })
    return VRoom
  }

  private async MReconcile(VRoom: CRoom) {
    await VRoom.VOpening
    try {
      return (await VRoom.VBuffer?.MReconcile(VRoom.VDoc)) ?? true
    } catch {
      this.VLog?.warn('collab reconciliation failed')
      return false
    }
  }

  private MRemove(VId: string, VRoom: CRoom) {
    if (this.VRooms.get(VId) !== VRoom) return
    clearTimeout(VRoom.VIdle)
    this.VRooms.delete(VId)
    this.VBus?.unsubscribe(VId)
    VRoom.MDestroy()
    FAdjustCollabRooms(-1)
  }

  private MIdle(VId: string, VRoom: CRoom) {
    const VTimer = setTimeout(async () => {
      const VOk = await this.MReconcile(VRoom)
      if (VTimer !== VRoom.VIdle || !VRoom.MIsEmpty() || this.VRooms.get(VId) !== VRoom) return
      if (VOk) this.MRemove(VId, VRoom)
      else this.MIdle(VId, VRoom)
    }, this.VIdleMs)
    VRoom.VIdle = VTimer.unref()
  }

  MLeave(VId: string, VConnection: ICollabConnection) {
    const VRoom = this.VRooms.get(VId)
    if (!VRoom?.MConnections().includes(VConnection)) return
    VRoom.MLeave(VConnection)
    this.MAnnounce(VId, VRoom)
    if (!VRoom.MIsEmpty()) return
    if (VRoom.VBuffer) {
      void VRoom.VBuffer.MFlush()
      this.MIdle(VId, VRoom)
    } else this.MRemove(VId, VRoom)
  }
}
