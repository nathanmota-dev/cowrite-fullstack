import cors from '@fastify/cors'
import Fastify, { type FastifyServerOptions } from 'fastify'
import {
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod'
import { FAuthRoutes } from './auth/auth-routes'
import { FRegisterDocs } from './common/docs/register-docs'
import { FErrorHandler, FNotFoundHandler } from './common/errors/error-handler'
import { VEnv } from './config/env'
import { FDocumentsRoutes } from './routes/documents/documents-routes'
import { FHealthRoutes } from './routes/health/health-routes'

export function FBuildApp(VOptions: FastifyServerOptions = { logger: VEnv.NODE_ENV !== 'test' }) {
  const VApp = Fastify(VOptions).withTypeProvider<ZodTypeProvider>()

  VApp.setValidatorCompiler(validatorCompiler)
  VApp.setSerializerCompiler(serializerCompiler)
  VApp.setErrorHandler(FErrorHandler)
  VApp.setNotFoundHandler(FNotFoundHandler)

  VApp.register(cors, {
    origin: VEnv.WEB_URL,
    // The session cookie travels with the requests of the web app.
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  })
  VApp.register(FRegisterDocs)
  VApp.register(FAuthRoutes)
  VApp.register(FHealthRoutes)
  VApp.register(FDocumentsRoutes, { prefix: '/documents' })

  return VApp
}
