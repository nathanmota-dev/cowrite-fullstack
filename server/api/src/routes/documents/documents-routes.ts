import {
  FPaginatedResponseSchema,
  VCreateDocumentRequestSchema,
  VDocumentAccessQuerySchema,
  VDocumentParamsSchema,
  VDocumentResponseSchema,
  VListDocumentsQuerySchema,
  VUpdateDocumentRequestSchema,
} from '@cowrite/contracts'
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod'
import { FRequireAccount, FRequireSession, FSessionUser } from '../../auth/session-plugin'
import { FErrorResponses } from '../../common/docs/error-responses'
import { FDocumentAccess, FRequireDocumentRole } from '../../documents/document-access'
import {
  FCreateDocument,
  FDeleteDocument,
  FListOwnedDocuments,
  FListSharedDocuments,
  FRenameDocument,
  FToDocumentResponse,
} from '../../documents/documents-service'

const VNotFound = 'No document with this id that you can access (`DocumentNotFound`).'
const VAccountRequired = 'Guests need an account for this (`AccountRequired`).'

export const FDocumentsRoutes: FastifyPluginAsyncZod = async (VApp) => {
  VApp.post(
    '/',
    {
      preHandler: [FRequireSession, FRequireAccount],
      schema: {
        tags: ['Documents'],
        summary: 'Create a document',
        description:
          'Creates an empty document owned by the signed-in user. The title is optional.',
        body: VCreateDocumentRequestSchema,
        response: {
          201: VDocumentResponseSchema.describe('The created document.'),
          ...FErrorResponses({ 400: true, 401: true, 403: VAccountRequired }),
        },
      },
    },
    async (VRequest, VReply) => {
      const VOwner = FSessionUser(VRequest)
      return VReply.status(201).send(
        await FCreateDocument({
          ownerId: VOwner.id,
          ownerName: VOwner.name,
          title: VRequest.body.title,
        }),
      )
    },
  )

  VApp.get(
    '/',
    {
      preHandler: [FRequireSession, FRequireAccount],
      schema: {
        tags: ['Documents'],
        summary: 'List my documents',
        description:
          'Documents the signed-in user owns (`scope=owned`) or was invited to (`scope=shared`), most recently changed first. Documents opened by a share link are not listed.',
        querystring: VListDocumentsQuerySchema,
        response: {
          200: FPaginatedResponseSchema(VDocumentResponseSchema).describe('A page of documents.'),
          ...FErrorResponses({ 400: true, 401: true, 403: VAccountRequired }),
        },
      },
    },
    async (VRequest) => {
      const { scope: VScope, ...VPage } = VRequest.query
      const FList = VScope === 'shared' ? FListSharedDocuments : FListOwnedDocuments
      return FList({ userId: FSessionUser(VRequest).id, ...VPage })
    },
  )

  VApp.get(
    '/:documentId',
    {
      preHandler: [FRequireSession, FRequireDocumentRole('viewer')],
      schema: {
        tags: ['Documents'],
        summary: 'Get a document',
        description: 'Guests read it too, with the token of a share link in `link`.',
        params: VDocumentParamsSchema,
        querystring: VDocumentAccessQuerySchema,
        response: {
          200: VDocumentResponseSchema.describe('The document, with your role in it.'),
          ...FErrorResponses({ 400: true, 401: true, 403: true, 404: VNotFound }),
        },
      },
    },
    async (VRequest) => FToDocumentResponse(FDocumentAccess(VRequest)),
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
        querystring: VDocumentAccessQuerySchema,
        body: VUpdateDocumentRequestSchema,
        response: {
          200: VDocumentResponseSchema.describe('The renamed document.'),
          ...FErrorResponses({ 400: true, 401: true, 403: true, 404: VNotFound }),
        },
      },
    },
    async (VRequest) => {
      const VAccess = FDocumentAccess(VRequest)
      const VRow = await FRenameDocument(VAccess.document.id, VRequest.body.title)
      return FToDocumentResponse({ ...VAccess, document: VRow })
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
