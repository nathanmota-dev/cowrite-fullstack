import './common/telemetry/bootstrap'
import { FBuildApp } from './app'
import { FShutdownTelemetry } from './common/telemetry/sdk'
import { VEnv } from './config/env'
import { VSql } from './db'

const VApp = FBuildApp()

let VIsShuttingDown = false

async function FShutdown(VSignal: NodeJS.Signals): Promise<void> {
  if (VIsShuttingDown) return
  VIsShuttingDown = true

  VApp.log.info({ signal: VSignal }, 'shutting down api')
  try {
    await VApp.close()
    await VSql.end({ timeout: 5 })
  } finally {
    await FShutdownTelemetry()
  }
  process.exit(0)
}

process.once('SIGINT', () => void FShutdown('SIGINT'))
process.once('SIGTERM', () => void FShutdown('SIGTERM'))

try {
  await VApp.listen({ host: VEnv.HOST, port: VEnv.PORT })
  VApp.log.info({ mode: VEnv.COLLAB_REDIS_ENABLED ? 'redis' : 'local' }, 'collab initialized')
} catch (VError) {
  VApp.log.error(VError)
  await FShutdownTelemetry()
  process.exit(1)
}
