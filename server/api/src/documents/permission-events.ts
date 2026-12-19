import { VPermissionContext } from '../collab/permission-context'

/** Called after the write commits. Periodic checks cover missed notifications. */
export async function FNotifyPermissionChanged(VDocumentId: string): Promise<void> {
  VPermissionContext.getStore()?.(VDocumentId.toLowerCase())
}
