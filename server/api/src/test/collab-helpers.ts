import type { AddressInfo } from 'node:net'
import {
  type TCollabServerMessage,
  type TPresenceUser,
  VCollabServerMessageSchema,
} from '@cowrite/contracts'
import type { FastifyInstance } from 'fastify'
import { expect, vi } from 'vitest'
import { WebSocket } from 'ws'
import { Awareness, applyAwarenessUpdate, encodeAwarenessUpdate } from 'y-protocols/awareness'
import * as Y from 'yjs'
import {
  FAwarenessFrame,
  FReadAwarenessFrame,
  FReadSync,
  FStepOne,
  FUpdate,
  VMessageType,
} from '../collab/protocol'
import { VWebOrigin } from './auth-helpers'

interface IConnectOptions {
  doc?: Y.Doc
  cookie?: string
  linkToken?: string
  /** `null` sends no `Origin` header. */
  origin?: string | null
  /** `false` leaves the server's pings without an answer, as a dead client does. */
  autoPong?: boolean
}

export interface ICollabClient {
  doc: Y.Doc
  /** The client's own cursor and the others' ones, as the server sent them. */
  awareness: Awareness
  synced: Promise<void>
  socket: WebSocket
  messages: TCollabServerMessage[]
  /** The raw text frames, to look for what must not be there. */
  frames: string[]
  closed: Promise<number>
}

/** Starts the API on a free port. `inject` does not do upgrades. */
export async function FListen(VApp: FastifyInstance): Promise<string> {
  await VApp.listen({ host: '127.0.0.1', port: 0 })
  return `ws://127.0.0.1:${(VApp.server.address() as AddressInfo).port}`
}

function FCreateSocket(VUrl: string, VOptions: IConnectOptions): WebSocket {
  const VQuery = VOptions.linkToken ? `?link=${encodeURIComponent(VOptions.linkToken)}` : ''
  const VOrigin = VOptions.origin === undefined ? VWebOrigin : VOptions.origin
  return new WebSocket(`${VUrl}${VQuery}`, {
    headers: {
      ...(VOrigin === null ? {} : { origin: VOrigin }),
      ...(VOptions.cookie ? { cookie: VOptions.cookie } : {}),
    },
    autoPong: VOptions.autoPong ?? true,
  })
}

/** Opens a socket that must be accepted, recording every message from the first one. */
export async function FConnect(
  VUrl: string,
  VOptions: IConnectOptions = {},
): Promise<ICollabClient> {
  const VSocket = FCreateSocket(VUrl, VOptions)
  const VFrames: string[] = []
  const VMessages: TCollabServerMessage[] = []
  const VDoc = VOptions.doc ?? new Y.Doc()
  let FReady: () => void
  const VSync = new Promise<void>((VResolve) => {
    FReady = VResolve
  })
  let VEditable = false
  function FSend(VUpdate: Uint8Array, VOrigin: unknown) {
    if (VOrigin !== VSocket && VSocket.readyState === WebSocket.OPEN) VSocket.send(FUpdate(VUpdate))
  }
  VDoc.on('update', FSend)
  const VAwareness = new Awareness(VDoc)
  VAwareness.setLocalState(null)
  VSocket.once('close', () => {
    VDoc.off('update', FSend)
    VAwareness.destroy()
  })
  VSocket.on('message', (VData, VBinary) => {
    if (VBinary) {
      if (!Buffer.isBuffer(VData)) throw new Error()
      if (VData[0] === VMessageType.Awareness) {
        applyAwarenessUpdate(VAwareness, FReadAwarenessFrame(VData), VSocket)
        return
      }
      const VReply = FReadSync(VDoc, VData, VSocket, () => true)
      if (VReply && VEditable && VOptions.doc) VSocket.send(VReply)
      if (VData[1] === 1) FReady()
      return
    }
    VFrames.push(VData.toString())
    const VMessage = VCollabServerMessageSchema.parse(JSON.parse(VData.toString()))
    if (VMessage.type === 'role')
      VEditable = VMessage.role === 'editor' || VMessage.role === 'owner'
    VMessages.push(VMessage)
  })
  const VClosed = new Promise<number>((VResolve) => VSocket.on('close', VResolve))
  await new Promise<void>((VResolve, VReject) => {
    VSocket.once('open', VResolve)
    VSocket.once('error', VReject)
  })
  VSocket.send(FStepOne(VDoc))
  return {
    doc: VDoc,
    awareness: VAwareness,
    synced: VSync,
    socket: VSocket,
    messages: VMessages,
    frames: VFrames,
    closed: VClosed,
  }
}

/** HTTP status of an upgrade that must be refused. */
export function FRefusedStatus(
  VUrl: string,
  VOptions: IConnectOptions = {},
): Promise<number | undefined> {
  const VSocket = FCreateSocket(VUrl, VOptions)
  return new Promise((VResolve, VReject) => {
    VSocket.once('unexpected-response', (VRequest, VResponse) => {
      VRequest.destroy()
      VResolve(VResponse.statusCode)
    })
    VSocket.once('open', () => VReject(new Error('The upgrade was accepted')))
    VSocket.once('error', VReject)
  })
}

/** The lists of people a client received, oldest first. */
export function FPresenceLists(VClient: ICollabClient): TPresenceUser[][] {
  return VClient.messages.flatMap((VMessage) =>
    VMessage.type === 'presence' ? [VMessage.users] : [],
  )
}

/** Waits until the last list a client received has exactly these people, in order. */
export async function FWaitForPresence(VClient: ICollabClient, VUserIds: string[]): Promise<void> {
  await vi.waitFor(() =>
    expect(
      FPresenceLists(VClient)
        .at(-1)
        ?.map((VUser) => VUser.userId),
    ).toEqual(VUserIds),
  )
}

/** Sets the client's own cursor and sends it, as the editor does. */
export function FSendCursor(VClient: ICollabClient, VState: Record<string, unknown>): void {
  VClient.awareness.setLocalState(VState)
  VClient.socket.send(
    FAwarenessFrame(encodeAwarenessUpdate(VClient.awareness, [VClient.awareness.clientID])),
  )
}

/** The states the client sees from the others, by client id. */
export function FCursors(VClient: ICollabClient): Map<number, Record<string, unknown>> {
  const VStates = new Map(VClient.awareness.getStates())
  VStates.delete(VClient.awareness.clientID)
  return VStates as Map<number, Record<string, unknown>>
}
