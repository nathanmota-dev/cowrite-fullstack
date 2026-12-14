import type { TCollabServerMessage, TDocumentRole, TPresenceUser } from '@cowrite/contracts'
import { WebSocket } from 'ws'

/**
 * An open socket with the identity resolved in the upgrade. It comes from the session and the
 * database, never from the client.
 */
export interface ICollabConnection {
  connectionId: string
  userId: string
  name: string
  isAnonymous: boolean
  role: TDocumentRole
  /** Share link used to enter, to resolve the role again. Never log it. */
  linkToken?: string
  socket: Pick<WebSocket, 'readyState' | 'send'>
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
    return { type: 'presence', users: [...this.VPeople.values()].map((VPerson) => VPerson.user) }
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
