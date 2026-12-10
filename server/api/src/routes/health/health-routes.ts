import { VHealthResponseSchema } from '@cowrite/contracts'
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'

export const FHealthRoutes: FastifyPluginAsyncZod = async (VApp) => {
  VApp.get(
    '/health',
    {
      schema: {
        tags: ['Health'],
        summary: 'Check the service status',
        description: 'Answers `ok` while the API is up. Does not check the database.',
        response: {
          200: VHealthResponseSchema.describe('The service is up.'),
        },
      },
    },
    async () => ({ status: 'ok' as const, timestamp: new Date().toISOString() }),
  )
}
