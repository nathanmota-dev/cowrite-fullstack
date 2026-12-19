import { VCollabServerMessageSchema } from '@cowrite/contracts'
import { describe, expect, it } from 'vitest'
import type { ICollabConnection } from './room'
import { CRoomRegistry } from './room-registry'

const VAnaId = '0b8f8e8a-3c4d-4e5f-8a9b-1c2d3e4f5a6b'
const VBiaId = '6f1c2b8e-2d47-4a59-9a77-0d6f6f7a9b10'

let VNextId = 0

function FFakeConnection(VUserId: string, VName: string) {
  const VSent: string[] = []
  const VConnection: ICollabConnection = {
    connectionId: `connection-${++VNextId}`,
    sessionId: 'session',
    userId: VUserId,
    name: VName,
    isAnonymous: false,
    role: 'viewer',
    socket: {
      close: () => {},
      readyState: 1,
      send: (VData: unknown) => void VSent.push(String(VData)),
    },
  }
  /** The names in each list this connection received. */
  const FNames = () =>
    VSent.map((VText) => {
      const VMessage = VCollabServerMessageSchema.parse(JSON.parse(VText))
      return VMessage.type === 'presence' ? VMessage.users.map((VUser) => VUser.name) : []
    })
  return { connection: VConnection, names: FNames }
}

describe('CRoomRegistry and CRoom', () => {
  it('keeps a room only while someone is in it', () => {
    const VRooms = new CRoomRegistry()
    const VAna = FFakeConnection(VAnaId, 'Ana')
    const VBia = FFakeConnection(VBiaId, 'Bia')

    VRooms.MJoin('doc-1', VAna.connection)
    VRooms.MJoin('doc-1', VBia.connection)
    VRooms.MJoin('doc-2', VBia.connection)
    expect(VRooms.MSize()).toBe(2)

    VRooms.MLeave('doc-2', VBia.connection)
    VRooms.MLeave('doc-1', VAna.connection)
    expect(VRooms.MSize()).toBe(1)
    VRooms.MLeave('doc-1', VBia.connection)
    // Leaving twice is harmless.
    VRooms.MLeave('doc-1', VBia.connection)
    expect(VRooms.MSize()).toBe(0)
  })

  it('keeps the place of a person whose first tab closes', () => {
    const VRooms = new CRoomRegistry()
    const VFirstTab = FFakeConnection(VAnaId, 'Ana')
    const VSecondTab = FFakeConnection(VAnaId, 'Ana')
    const VBia = FFakeConnection(VBiaId, 'Bia')

    VRooms.MJoin('doc', VFirstTab.connection)
    VRooms.MJoin('doc', VBia.connection)
    VRooms.MJoin('doc', VSecondTab.connection)
    VRooms.MLeave('doc', VFirstTab.connection)

    expect(VBia.names()).toEqual([['Ana', 'Bia']])
    expect(VSecondTab.names()).toEqual([['Ana', 'Bia']])
  })

  it('tells everyone when a person comes back in another tab with a new name', () => {
    const VRooms = new CRoomRegistry()
    const VFirstTab = FFakeConnection(VAnaId, '')
    const VRenamedTab = FFakeConnection(VAnaId, 'Ana')

    VRooms.MJoin('doc', VFirstTab.connection)
    VRooms.MJoin('doc', VRenamedTab.connection)

    expect(VFirstTab.names()).toEqual([[''], ['Ana']])
    expect(VRenamedTab.names()).toEqual([['Ana']])
  })

  it('does not send to a socket that is closing', () => {
    const VRooms = new CRoomRegistry()
    const VAna = FFakeConnection(VAnaId, 'Ana')
    VRooms.MJoin('doc', VAna.connection)
    VAna.connection.socket = { ...VAna.connection.socket, readyState: 2 }

    VRooms.MJoin('doc', FFakeConnection(VBiaId, 'Bia').connection)

    expect(VAna.names()).toEqual([['Ana']])
  })
})
