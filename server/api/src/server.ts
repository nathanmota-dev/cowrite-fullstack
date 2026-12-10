import { FBuildApp } from './app'
import { VEnv } from './config/env'

const VApp = FBuildApp()

try {
  await VApp.listen({ host: VEnv.HOST, port: VEnv.PORT })
} catch (VError) {
  VApp.log.error(VError)
  process.exit(1)
}
