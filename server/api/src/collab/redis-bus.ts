import { randomUUID } from 'node:crypto'
import { VPresenceUserSchema } from '@cowrite/contracts'
import type { FastifyBaseLogger } from 'fastify'
import { Redis } from 'ioredis'
import { z } from 'zod'

const VBase = z.object({ instanceId: z.uuid() })
const VEvent = z.discriminatedUnion('type', [
  VBase.extend({ type: z.literal('presence'), users: z.array(VPresenceUserSchema) }),
  VBase.extend({ type: z.literal('sync'), frame: z.string() }),
  VBase.extend({ type: z.literal('request') }),
  VBase.extend({ type: z.literal('permission') }),
])
type TEvent = z.infer<typeof VEvent>
function FChannels(VId: string): [string, string, string] {
  return [`doc:${VId}:presence`, `perm:${VId}`, `doc:${VId}:sync`]
}

export function FRedisBus(
  VUrl: string,
  VLog: FastifyBaseLogger,
  VReceive: (VId: string, VMessage: TEvent) => void,
  VRefresh: () => void,
) {
  const VId = randomUUID()
  const VOptions = {
    enableOfflineQueue: false,
    autoResubscribe: false,
    autoResendUnfulfilledCommands: false,
    maxRetriesPerRequest: 0,
    commandTimeout: 1500,
  }
  const VPublisher = new Redis(VUrl, VOptions)
  const VSubscriber = new Redis(VUrl, VOptions)
  function FError() {
    VLog.warn('collab Redis unavailable')
  }
  for (const VClient of [VPublisher, VSubscriber]) {
    VClient.on('error', FError)
    VClient.on('ready', () => {
      if (VPublisher.status === 'ready' && VSubscriber.status === 'ready') VRefresh()
    })
  }
  VSubscriber.on('message', (VChannel, VData) => {
    const VPermission = VChannel.startsWith('perm:')
    const VDocumentId = VChannel.split(':')[1]
    try {
      const VMessage = VEvent.parse(JSON.parse(VData))
      if (
        !VDocumentId ||
        VChannel.endsWith(':sync') !== (VMessage.type === 'sync') ||
        VPermission !== (VMessage.type === 'permission')
      )
        throw new Error()
      if (VMessage.instanceId !== VId) VReceive(VDocumentId, VMessage)
    } catch {
      VLog.warn('invalid collab Redis message')
    }
  })
  return {
    async subscribe(VDocumentId: string) {
      if (VSubscriber.status !== 'ready') return
      await VSubscriber.subscribe(...FChannels(VDocumentId)).catch(FError)
    },
    unsubscribe(VDocumentId: string) {
      if (VSubscriber.status === 'ready')
        void VSubscriber.unsubscribe(...FChannels(VDocumentId)).catch(FError)
    },
    publish(
      VDocumentId: string,
      VMessage: Omit<TEvent, 'instanceId'> & {
        users?: z.infer<typeof VPresenceUserSchema>[]
        frame?: string
      },
    ) {
      const VChannel =
        FChannels(VDocumentId)[
          VMessage.type === 'permission' ? 1 : VMessage.type === 'sync' ? 2 : 0
        ]
      void VPublisher.publish(VChannel, JSON.stringify({ ...VMessage, instanceId: VId })).catch(
        FError,
      )
    },
    async close() {
      if (VPublisher.status === 'ready') await VPublisher.quit().catch(FError)
      VPublisher.disconnect()
      VSubscriber.disconnect()
    },
  }
}
