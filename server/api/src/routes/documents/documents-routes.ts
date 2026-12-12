import {
  FPaginatedResponseSchema,
  VCreateDocumentRequestSchema,
  VDocumentParamsSchema,
  VDocumentResponseSchema,
  VListDocumentsQuerySchema,
  VUpdateDocumentRequestSchema,
} from '@cowrite/contracts'
import type { FastifyRequest } from 'fastify'
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod'
import { FRequireSession } from '../../auth/session-plugin'
import { FErrorResponses } from '../../common/docs/error-responses'
import { FRequireDocumentRole } from '../../documents/document-access'
import {
  FCreateDocument,
  FDeleteDocument,
  FListOwnedDocuments,
  FRenameDocument,
  FToDocumentResponse,
} from '../../documents/documents-service'

const VNotFound = 'No document with this id that you can access (`DocumentNotFound`).'

/**
 * The document and role loaded by `FRequireDocumentRole`.
 */
function FDocumentAccess(VRequest: FastifyRequest) {
  if (!VRequest.document || !VRequest.documentRole) {
    throw new Error('FRequireDocumentRole must run before this handler')
  }
  return { document: VRequest.document, role: VRequest.documentRole }
}

function FUserId(VRequest: FastifyRequest): string {
  if (!VRequest.user) throw new Error('FRequireSession must run before this handler')
  return VRequest.user.id
}

export const FDocumentsRoutes: FastifyPluginAsyncZod = async (VApp) => {
  VApp.post(
    '/',
    {
      preHandler: FRequireSession,
      schema: {
        tags: ['Documents'],
        summary: 'Create a document',
        description:
          'Creates an empty document owned by the signed-in user. The title is optional.',
        body: VCreateDocumentRequestSchema,
        response: {
          201: VDocumentResponseSchema.describe('The created document.'),
          ...FErrorResponses({ 400: true, 401: true }),
        },
      },
    },
    async (VRequest, VReply) =>
      VReply.status(201).send(
        await FCreateDocument({ ownerId: FUserId(VRequest), title: VRequest.body.title }),
      ),
  )

  VApp.get(
    '/',
    {
      preHandler: FRequireSession,
      schema: {
        tags: ['Documents'],
        summary: 'List my documents',
        description: 'Documents the signed-in user owns, most recently changed first.',
        querystring: VListDocumentsQuerySchema,
        response: {
          200: FPaginatedResponseSchema(VDocumentResponseSchema).describe('A page of documents.'),
          ...FErrorResponses({ 400: true, 401: true }),
        },
      },
    },
    async (VRequest) => FListOwnedDocuments({ userId: FUserId(VRequest), ...VRequest.query }),
  )

  VApp.get(
    '/:documentId',
    {
      preHandler: [FRequireSession, FRequireDocumentRole('viewer')],
      schema: {
        tags: ['Documents'],
        summary: 'Get a document',
        params: VDocumentParamsSchema,
        response: {
          200: VDocumentResponseSchema.describe('The document, with your role in it.'),
          ...FErrorResponses({ 400: true, 401: true, 403: true, 404: VNotFound }),
        },
      },
    },
    async (VRequest) => {
      const { document: VDocument, role: VRole } = FDocumentAccess(VRequest)
      return FToDocumentResponse(VDocument, VRole)
    },
  )

  VApp.patch(
    '/:documentId',
    {
      preHandler: [FRequireSession, FRequireDocumentRole('editor')],
      schema: {
        tags: ['Documents'],
        summary: 'Rename a document',
        description: 'Needs the editor role or higher.',
        params: VDocumentParamsSchema,
        body: VUpdateDocumentRequestSchema,
        response: {
          200: VDocumentResponseSchema.describe('The renamed document.'),
          ...FErrorResponses({ 400: true, 401: true, 403: true, 404: VNotFound }),
        },
      },
    },
    async (VRequest) => {
      const { document: VDocument, role: VRole } = FDocumentAccess(VRequest)
      const VRow = await FRenameDocument(VDocument.id, VRequest.body.title)
      return FToDocumentResponse(VRow, VRole)
    },
  )

  VApp.delete(
    '/:documentId',
    {
      preHandler: [FRequireSession, FRequireDocumentRole('owner')],
      schema: {
        tags: ['Documents'],
        summary: 'Delete a document',
        description: 'Only the owner deletes. The deletion is permanent.',
        params: VDocumentParamsSchema,
        response: {
          204: z.null().describe('The document was deleted.'),
          ...FErrorResponses({ 400: true, 401: true, 403: true, 404: VNotFound }),
        },
      },
    },
    async (VRequest, VReply) => {
      await FDeleteDocument(FDocumentAccess(VRequest).document.id)
      return VReply.status(204).send(null)
    },
  )
}
