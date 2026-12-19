import type { TCollabServerMessage, TDocumentRole, TPresenceUser } from '@cowrite/contracts'
import { WebSocket } from 'ws'
import * as Y from 'yjs'
import { FCountUpdate } from '../common/telemetry/metrics'
import type { CUpdateBuffer } from './persistence'
import { FReadSync, FUpdate } from './protocol'

/**
 * An open socket with the identity resolved in the upgrade. It comes from the session and the
 * database, never from the client.
 */
export interface ICollabConnection {
  connectionId: string
  sessionId: string
  userId: string
  name: string
  isAnonymous: boolean
  role: TDocumentRole
  /** Share link used to enter, to resolve the role again. Never log it. */
  linkToken?: string
  socket: Pick<WebSocket, 'readyState' | 'send' | 'close'>
}

interface IPerson {
  user: TPresenceUser
  connections: Set<ICollabConnection>
}

/**
 * The connections of one document in this instance. A person with several tabs counts once.
 */
export class CRoom {
  /** By user id, in order of arrival. A person keeps the place while a tab is open. */
  private readonly VPeople = new Map<string, IPerson>()

  VOpening = Promise.resolve()
  VDoc = new Y.Doc()
  VBuffer?: CUpdateBuffer
  VIdle?: NodeJS.Timeout
  private readonly VDenied = new WeakSet<ICollabConnection>()

  MBind(VPublish: (VFrame: Uint8Array) => void) {
    this.VDoc.on('update', (VUpdate: Uint8Array, VOrigin: ICollabConnection | null) => {
      const VFrame = FUpdate(VUpdate)
      for (const VPeer of this.MConnections()) {
        if (VPeer !== VOrigin && VPeer.socket.readyState === WebSocket.OPEN)
          VPeer.socket.send(VFrame)
      }
      if (VOrigin) {
        this.VBuffer?.MAdd(VUpdate)
        VPublish(VFrame)
      }
    })
  }

  MRead(VFrame: Uint8Array, VConnection: ICollabConnection | null) {
    return FReadSync(this.VDoc, VFrame, VConnection, () => {
      if (!VConnection) return true
      const VAllowed = VConnection.role === 'editor' || VConnection.role === 'owner'
      FCountUpdate(VAllowed)
      if (!VAllowed && !this.VDenied.has(VConnection)) {
        this.VDenied.add(VConnection)
        FSendMessage(VConnection, { type: 'permission-denied', reason: 'read-only' })
      }
      return VAllowed
    })
  }

  private readonly VRemote = new Map<string, { users: TPresenceUser[]; seen: number }>()

  MLocal() {
    return [...this.VPeople.values()].map((VPerson) => VPerson.user)
  }

  MConnections() {
    return [...this.VPeople.values()].flatMap((VPerson) => [...VPerson.connections])
  }

  MReceive(VId: string, VUsers: TPresenceUser[]) {
    const VPrevious = this.VRemote.get(VId)?.users ?? []
    if (VUsers.length) this.VRemote.set(VId, { users: VUsers, seen: Date.now() })
    else this.VRemote.delete(VId)
    if (JSON.stringify(VPrevious) !== JSON.stringify(VUsers))
      this.MBroadcast(this.MPresenceMessage())
  }

  MExpire(VCutoff: number) {
    for (const [VId, VEntry] of this.VRemote) if (VEntry.seen <= VCutoff) this.MReceive(VId, [])
  }

  MIsEmpty(): boolean {
    return this.VPeople.size === 0
  }

  /**
   * Sends the list to everyone when the person arrives, or only to the new tab when the person
   * was already here.
   */
  MJoin(VConnection: ICollabConnection): void {
    const VPerson = this.VPeople.get(VConnection.userId)
    if (VPerson && VPerson.user.name === VConnection.name) {
      VPerson.connections.add(VConnection)
      FSendMessage(VConnection, this.MPresenceMessage())
      return
    }

    this.VPeople.set(VConnection.userId, {
      user: {
        userId: VConnection.userId,
        name: VConnection.name,
        isAnonymous: VConnection.isAnonymous,
      },
      connections: new Set(VPerson?.connections).add(VConnection),
    })
    this.MBroadcast(this.MPresenceMessage())
  }

  /** Sends the list to who stays, once the person's last tab is gone. */
  MLeave(VConnection: ICollabConnection): void {
    const VPerson = this.VPeople.get(VConnection.userId)
    if (!VPerson?.connections.delete(VConnection) || VPerson.connections.size > 0) return
    this.VPeople.delete(VConnection.userId)
    this.MBroadcast(this.MPresenceMessage())
  }

  private MPresenceMessage(): TCollabServerMessage {
    const VUsers = new Map(this.MLocal().map((VUser) => [VUser.userId, VUser]))
    for (const VEntry of this.VRemote.values()) {
      for (const VUser of VEntry.users)
        if (!VUsers.has(VUser.userId)) VUsers.set(VUser.userId, VUser)
    }
    return { type: 'presence', users: [...VUsers.values()] }
  }

  private MBroadcast(VMessage: TCollabServerMessage): void {
    for (const VPerson of this.VPeople.values()) {
      for (const VConnection of VPerson.connections) FSendMessage(VConnection, VMessage)
    }
  }
}

/** Sends a control message, unless the socket is already closing. */
export function FSendMessage(
  VConnection: Pick<ICollabConnection, 'socket'>,
  VMessage: TCollabServerMessage,
): void {
  if (VConnection.socket.readyState !== WebSocket.OPEN) return
  VConnection.socket.send(JSON.stringify(VMessage))
}
