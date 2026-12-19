import { AsyncLocalStorage } from 'node:async_hooks'

// Route services share their calling app's publisher even when several apps run in one process.
export const VPermissionContext = new AsyncLocalStorage<(VId: string) => void>()
