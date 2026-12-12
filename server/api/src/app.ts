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
import { VLoggerOptions } from './common/logging/logger-options'
import { VEnv } from './config/env'
import { FDocumentContentRoutes } from './routes/documents/document-content-routes'
import { FDocumentsRoutes } from './routes/documents/documents-routes'
import { FHealthRoutes } from './routes/health/health-routes'
import { FMembersRoutes } from './routes/members/members-routes'
import { FShareLinksRoutes } from './routes/share-links/share-links-routes'

export function FBuildApp(
  VOptions: FastifyServerOptions = { logger: VEnv.NODE_ENV !== 'test' && VLoggerOptions },
) {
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
  VApp.register(FDocumentContentRoutes, { prefix: '/documents/:documentId/content' })
  VApp.register(FMembersRoutes, { prefix: '/documents/:documentId/members' })
  VApp.register(FShareLinksRoutes, { prefix: '/documents/:documentId/share-links' })

  return VApp
}
