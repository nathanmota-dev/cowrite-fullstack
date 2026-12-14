import { FAdjustCollabRooms } from '../common/telemetry/metrics'
import { CRoom, type ICollabConnection } from './room'

/**
 * The rooms of this instance, by document id. A room exists only while someone is in it.
 */
export class CRoomRegistry {
  private readonly VRooms = new Map<string, CRoom>()

  /** How many documents are open. */
  MSize(): number {
    return this.VRooms.size
  }

  MJoin(VDocumentId: string, VConnection: ICollabConnection): void {
    let VRoom = this.VRooms.get(VDocumentId)
    if (!VRoom) {
      VRoom = new CRoom()
      this.VRooms.set(VDocumentId, VRoom)
      FAdjustCollabRooms(1)
    }
    VRoom.MJoin(VConnection)
  }

  MLeave(VDocumentId: string, VConnection: ICollabConnection): void {
    const VRoom = this.VRooms.get(VDocumentId)
    if (!VRoom) return
    VRoom.MLeave(VConnection)
    if (!VRoom.MIsEmpty()) return
    this.VRooms.delete(VDocumentId)
    FAdjustCollabRooms(-1)
  }
}
