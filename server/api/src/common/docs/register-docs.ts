import swagger from '@fastify/swagger'
import scalar from '@scalar/fastify-api-reference'
import type { FastifyInstance } from 'fastify'
import fp from 'fastify-plugin'
import { jsonSchemaTransform, jsonSchemaTransformObject } from 'fastify-type-provider-zod'

/**
 * OpenAPI spec at `/docs/openapi.json` and the Scalar reference at `/docs`.
 * Must be registered before the routes. Wrapped in `fastify-plugin` so swagger sees the
 * routes of every scope.
 */
async function FDocsPlugin(VApp: FastifyInstance) {
  await VApp.register(swagger, {
    openapi: {
      info: {
        title: 'Cowrite API',
        version: '0.1.0',
      },
      tags: [{ name: 'Health', description: 'Service status.' }],
    },
    transform: jsonSchemaTransform,
    transformObject: jsonSchemaTransformObject,
  })

  await VApp.register(scalar, { routePrefix: '/docs' })
}

export const FRegisterDocs = fp(FDocsPlugin, { name: 'docs' })
