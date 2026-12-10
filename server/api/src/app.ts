import cors from '@fastify/cors'
import Fastify, { type FastifyServerOptions } from 'fastify'
import {
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod'
import { FRegisterDocs } from './common/docs/register-docs'
import { FErrorHandler, FNotFoundHandler } from './common/errors/error-handler'
import { VEnv } from './config/env'
import { FHealthRoutes } from './routes/health/health-routes'

export function FBuildApp(VOptions: FastifyServerOptions = { logger: VEnv.NODE_ENV !== 'test' }) {
  const VApp = Fastify(VOptions).withTypeProvider<ZodTypeProvider>()

  VApp.setValidatorCompiler(validatorCompiler)
  VApp.setSerializerCompiler(serializerCompiler)
  VApp.setErrorHandler(FErrorHandler)
  VApp.setNotFoundHandler(FNotFoundHandler)

  VApp.register(cors, { origin: VEnv.CORS_ORIGIN })
  VApp.register(FRegisterDocs)
  VApp.register(FHealthRoutes)

  return VApp
}
