import type { AddressInfo } from 'node:net'
import {
  type TCollabServerMessage,
  type TPresenceUser,
  VCollabServerMessageSchema,
} from '@cowrite/contracts'
import type { FastifyInstance } from 'fastify'
import { expect, vi } from 'vitest'
import { WebSocket } from 'ws'
import { VWebOrigin } from './auth-helpers'

interface IConnectOptions {
  cookie?: string
  linkToken?: string
  /** `null` sends no `Origin` header. */
  origin?: string | null
  /** `false` leaves the server's pings without an answer, as a dead client does. */
  autoPong?: boolean
}

export interface ICollabClient {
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
  VSocket.on('message', (VData) => {
    VFrames.push(VData.toString())
    VMessages.push(VCollabServerMessageSchema.parse(JSON.parse(VData.toString())))
  })
  const VClosed = new Promise<number>((VResolve) => VSocket.on('close', VResolve))
  await new Promise<void>((VResolve, VReject) => {
    VSocket.once('open', VResolve)
    VSocket.once('error', VReject)
  })
  return { socket: VSocket, messages: VMessages, frames: VFrames, closed: VClosed }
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
