import {
  VDocumentAccessQuerySchema,
  VDocumentContentResponseSchema,
  VDocumentParamsSchema,
  VUpdateDocumentContentRequestSchema,
} from '@cowrite/contracts'
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { FRequireSession } from '../../auth/session-plugin'
import { FErrorResponses } from '../../common/docs/error-responses'
import { FDocumentAccess, FRequireDocumentRole } from '../../documents/document-access'
import { FGetDocumentContent, FSaveDocumentContent } from '../../documents/document-content-service'

const VNotFound = 'No document with this id that you can access (`DocumentNotFound`).'

/**
 * Content of a document, read and saved whole. Registered under `/documents/:documentId/content`.
 */
export const FDocumentContentRoutes: FastifyPluginAsyncZod = async (VApp) => {
  VApp.get(
    '/',
    {
      preHandler: [FRequireSession, FRequireDocumentRole('viewer')],
      schema: {
        tags: ['Documents'],
        summary: 'Get the content of a document',
        description: 'Guests read it too, with the token of a share link in `link`.',
        params: VDocumentParamsSchema,
        querystring: VDocumentAccessQuerySchema,
        response: {
          200: VDocumentContentResponseSchema.describe('The content, or `null` if never saved.'),
          ...FErrorResponses({ 400: true, 401: true, 403: true, 404: VNotFound }),
        },
      },
    },
    async (VRequest) => FGetDocumentContent(FDocumentAccess(VRequest).document.id),
  )

  VApp.put(
    '/',
    {
      preHandler: [FRequireSession, FRequireDocumentRole('editor')],
      schema: {
        tags: ['Documents'],
        summary: 'Save the content of a document',
        description:
          'Replaces the whole content (the last save wins) and updates the document `updatedAt`. Needs the editor role or higher. The body is limited to 1 MiB.',
        params: VDocumentParamsSchema,
        querystring: VDocumentAccessQuerySchema,
        body: VUpdateDocumentContentRequestSchema,
        response: {
          200: VDocumentContentResponseSchema.describe('The saved content.'),
          ...FErrorResponses({ 400: true, 401: true, 403: true, 404: VNotFound }),
        },
      },
    },
    async (VRequest) =>
      FSaveDocumentContent(FDocumentAccess(VRequest).document.id, VRequest.body.content),
  )
}
