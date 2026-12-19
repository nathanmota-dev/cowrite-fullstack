import {
  type TCollabServerMessage,
  type TDocumentRole,
  type TPresenceUser,
  VCollabTrackedUpdateFrame,
} from '@cowrite/contracts'
import { WebSocket } from 'ws'
import {
  Awareness,
  applyAwarenessUpdate,
  encodeAwarenessUpdate,
  removeAwarenessStates,
} from 'y-protocols/awareness'
import * as Y from 'yjs'
import { FCountUpdate } from '../common/telemetry/metrics'
import type { CUpdateBuffer } from './persistence'
import {
  FAwarenessFrame,
  FDecodeAwareness,
  FEncodeAwareness,
  FReadAwarenessFrame,
  FReadSync,
  FReadTrackedUpdate,
  FUpdate,
} from './protocol'

/** A cursor and a selection take a few hundred bytes: anything past this is not one. */
export const VMaxAwarenessBytes = 4 * 1024

/** The awareness client a connection controls, the first one it used. */
interface IAwarenessOwner {
  clientId: number
  /**
   * Added to the client's clocks. A tab that comes back reuses its client id with the clock it
   * had, which may be behind the one this room gave its removal: without this, the room would
   * ignore the tab's cursor until its clock caught up.
   */
  clockOffset: number
}

function FIsConnection(VOrigin: unknown): VOrigin is ICollabConnection {
  return typeof VOrigin === 'object' && VOrigin !== null && 'socket' in VOrigin
}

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

interface ITrackedOrigin {
  connection: ICollabConnection
  integrated?: Uint8Array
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

  /**
   * Where each person is in the text: cursors and selections, never stored. The room has no
   * state of its own here, only the connections' ones, in a document apart from the content's,
   * which is replaced when the room opens.
   */
  readonly VAwareness = new Awareness(new Y.Doc())
  private readonly VOwners = new Map<ICollabConnection, IAwarenessOwner>()
  /** Sends to the other instances the changes made by this instance's connections. */
  VPublishAwareness?: (VUpdate: Uint8Array) => void

  constructor() {
    this.VAwareness.setLocalState(null)
    this.VAwareness.on(
      'update',
      (VChanges: { added: number[]; updated: number[]; removed: number[] }, VOrigin: unknown) => {
        const VClients = [...VChanges.added, ...VChanges.updated, ...VChanges.removed]
        const VUpdate = encodeAwarenessUpdate(this.VAwareness, VClients)
        const VFrame = FAwarenessFrame(VUpdate)
        for (const VPeer of this.MConnections()) {
          if (VPeer !== VOrigin && VPeer.socket.readyState === WebSocket.OPEN)
            VPeer.socket.send(VFrame)
        }
        if (FIsConnection(VOrigin)) this.VPublishAwareness?.(VUpdate)
      },
    )
  }

  /**
   * A cursor from a connection. Only the client id the connection used first counts, so nobody
   * moves or removes someone else's cursor, and `user` is replaced with the session's id and
   * name, so nobody shows up as someone else. A state too large is dropped.
   */
  MReadAwareness(VFrame: Uint8Array, VConnection: ICollabConnection) {
    const VUpdate = FReadAwarenessFrame(VFrame)
    if (VUpdate.byteLength > VMaxAwarenessBytes) return
    const VEntries = FDecodeAwareness(VUpdate)
    const VOwner = this.VOwners.get(VConnection) ?? this.MClaim(VEntries[0], VConnection)
    if (!VOwner) return
    const VUser = { id: VConnection.userId, name: VConnection.name }
    const VMine = VEntries.filter((VEntry) => VEntry.clientId === VOwner.clientId).map(
      (VEntry) => ({
        clientId: VEntry.clientId,
        clock: VEntry.clock + VOwner.clockOffset,
        state: VEntry.state && { ...VEntry.state, user: VUser },
      }),
    )
    if (VMine.length === 0) return
    applyAwarenessUpdate(this.VAwareness, FEncodeAwareness(VMine), VConnection)
  }

  /**
   * A client id is free unless it is another person's, here or on another instance. The same
   * person takes it over from an older connection: a tab that reconnects before the server saw
   * its old socket drop keeps its client id.
   */
  private MClaim(
    VEntry: { clientId: number; clock: number } | undefined,
    VConnection: ICollabConnection,
  ) {
    if (!VEntry) return undefined
    for (const [VOther, VOwner] of this.VOwners) {
      if (VOwner.clientId !== VEntry.clientId) continue
      if (VOther.userId !== VConnection.userId) return
      this.VOwners.delete(VOther)
    }
    const VState = this.VAwareness.getStates().get(VEntry.clientId) as
      | { user?: { id?: unknown } }
      | undefined
    if (VState && VState.user?.id !== VConnection.userId) return
    const VKnownClock = this.VAwareness.meta.get(VEntry.clientId)?.clock ?? -1
    const VOwner = {
      clientId: VEntry.clientId,
      clockOffset: Math.max(0, VKnownClock + 1 - VEntry.clock),
    }
    this.VOwners.set(VConnection, VOwner)
    return VOwner
  }

  /** Cursors from another instance, already checked there. */
  MReceiveAwareness(VUpdate: Uint8Array) {
    applyAwarenessUpdate(this.VAwareness, VUpdate, null)
  }

  /**
   * The current cursors as one update: every one, for a client that just arrived, or only this
   * instance's connections, for another instance that asked. `undefined` when there is none.
   */
  MAwarenessUpdate(VOnlyLocal = false) {
    const VStates = this.VAwareness.getStates()
    const VClients = VOnlyLocal
      ? [...this.VOwners.values()]
          .map((VOwner) => VOwner.clientId)
          .filter((VId) => VStates.has(VId))
      : [...VStates.keys()]
    return VClients.length ? encodeAwarenessUpdate(this.VAwareness, VClients) : undefined
  }

  MDestroy() {
    this.VAwareness.destroy()
    this.VAwareness.doc.destroy()
    this.VDoc.destroy()
  }

  MBind(VPublish: (VFrame: Uint8Array) => void) {
    this.VDoc.on(
      'update',
      (VUpdate: Uint8Array, VOrigin: ICollabConnection | ITrackedOrigin | null) => {
        const VPeerSource = VOrigin && 'connection' in VOrigin ? VOrigin.connection : VOrigin
        const VFrame = FUpdate(VUpdate)
        for (const VPeer of this.MConnections()) {
          if (VPeer !== VPeerSource && VPeer.socket.readyState === WebSocket.OPEN)
            VPeer.socket.send(VFrame)
        }
        if (VOrigin) {
          if ('connection' in VOrigin) VOrigin.integrated = VUpdate
          else this.VBuffer?.MAdd(VUpdate)
          VPublish(VFrame)
        }
      },
    )
  }

  MRead(VFrame: Uint8Array, VConnection: ICollabConnection | null) {
    if (VConnection && VFrame[0] === VCollabTrackedUpdateFrame) {
      const { id: VId, update: VUpdate } = FReadTrackedUpdate(VFrame)
      if (!this.MCanEdit(VConnection)) return
      const VOrigin: ITrackedOrigin = { connection: VConnection }
      Y.applyUpdate(this.VDoc, VUpdate, VOrigin)
      // A replay may already be in room memory. Its receipt still requires a committed write.
      // Include pending changes that this update allowed Yjs to integrate as well.
      this.VBuffer?.MAdd(
        VUpdate,
        () => FSendMessage(VConnection, { type: 'saved', updateId: VId }),
        VOrigin.integrated,
      )
      return
    }
    return FReadSync(this.VDoc, VFrame, VConnection, () => this.MCanEdit(VConnection))
  }

  private MCanEdit(VConnection: ICollabConnection | null) {
    if (!VConnection) return true
    const VAllowed = VConnection.role === 'editor' || VConnection.role === 'owner'
    FCountUpdate(VAllowed)
    if (!VAllowed && !this.VDenied.has(VConnection)) {
      this.VDenied.add(VConnection)
      FSendMessage(VConnection, { type: 'permission-denied', reason: 'read-only' })
    }
    return VAllowed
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
    const VOwner = this.VOwners.get(VConnection)
    if (VOwner) {
      this.VOwners.delete(VConnection)
      removeAwarenessStates(this.VAwareness, [VOwner.clientId], VConnection)
    }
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
