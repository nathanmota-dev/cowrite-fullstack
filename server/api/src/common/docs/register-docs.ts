import swagger from '@fastify/swagger'
import scalar from '@scalar/fastify-api-reference'
import type { FastifyInstance } from 'fastify'
import fp from 'fastify-plugin'
import { jsonSchemaTransform, jsonSchemaTransformObject } from 'fastify-type-provider-zod'

/**
 * OpenAPI spec at `/docs/openapi.json` and the Scalar reference at `/docs`, with two sources:
 * the API's own routes and the Better Auth routes (`/api/auth/*`, from its `openAPI` plugin).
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
      tags: [
        { name: 'Health', description: 'Service status.' },
        { name: 'Documents', description: 'Create, list, rename and delete documents.' },
        {
          name: 'Sharing',
          description: 'Invite members to a document and create or revoke its share links.',
        },
        {
          name: 'Users',
          description: 'Manage users and their sessions. Every route requires the admin role.',
        },
      ],
    },
    transform: jsonSchemaTransform,
    transformObject: jsonSchemaTransformObject,
  })

  await VApp.register(scalar, {
    routePrefix: '/docs',
    configuration: {
      sources: [
        { title: 'API', url: '/docs/openapi.json' },
        { title: 'Auth', url: '/api/auth/open-api/generate-schema' },
      ],
    },
  })
}

export const FRegisterDocs = fp(FDocsPlugin, { name: 'docs' })
