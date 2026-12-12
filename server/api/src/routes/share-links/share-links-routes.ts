import {
  VCreatedShareLinkResponseSchema,
  VCreateShareLinkRequestSchema,
  VDocumentParamsSchema,
  VShareLinkParamsSchema,
  VShareLinkResponseSchema,
} from '@cowrite/contracts'
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod'
import { FRequireSession, FSessionUser } from '../../auth/session-plugin'
import { FErrorResponses } from '../../common/docs/error-responses'
import {
  FIncrementShareLinkCreated,
  FIncrementShareLinkRevoked,
} from '../../common/telemetry/metrics'
import { FWithSpan } from '../../common/telemetry/spans'
import { FRequireDocumentRole } from '../../documents/document-access'
import {
  FCreateShareLink,
  FListShareLinks,
  FRevokeShareLink,
} from '../../documents/share-links-service'

const VDocumentNotFound = 'No document with this id that you can access (`DocumentNotFound`).'
const VForbidden = 'Only the owner manages the links (`Forbidden`).'

/**
 * Share links of a document, under `/documents/:documentId/share-links`.
 */
export const FShareLinksRoutes: FastifyPluginAsyncZod = async (VApp) => {
  VApp.get(
    '/',
    {
      preHandler: [FRequireSession, FRequireDocumentRole('owner')],
      schema: {
        tags: ['Sharing'],
        summary: 'List the active share links',
        description: 'Links not revoked and not expired, newest first. The token is never listed.',
        params: VDocumentParamsSchema,
        response: {
          200: z.array(VShareLinkResponseSchema).describe('The active links.'),
          ...FErrorResponses({ 400: true, 401: true, 403: VForbidden, 404: VDocumentNotFound }),
        },
      },
    },
    async (VRequest) =>
      FWithSpan('sharing.list_links', { 'cowrite.document.id': VRequest.params.documentId }, () =>
        FListShareLinks(VRequest.params.documentId),
      ),
  )

  VApp.post(
    '/',
    {
      preHandler: [FRequireSession, FRequireDocumentRole('owner')],
      schema: {
        tags: ['Sharing'],
        summary: 'Create a share link',
        description:
          'Whoever opens the document with the token gets the role, even without an account. The token appears only in this response.',
        params: VDocumentParamsSchema,
        body: VCreateShareLinkRequestSchema,
        response: {
          201: VCreatedShareLinkResponseSchema.describe('The link, with its token.'),
          ...FErrorResponses({ 400: true, 401: true, 403: VForbidden, 404: VDocumentNotFound }),
        },
      },
    },
    async (VRequest, VReply) => {
      const VUserId = FSessionUser(VRequest).id
      const VLink = await FWithSpan(
        'sharing.create_link',
        {
          'cowrite.document.id': VRequest.params.documentId,
          'cowrite.sharing.role': VRequest.body.role,
        },
        async (VSpan) => {
          const VCreated = await FCreateShareLink({
            documentId: VRequest.params.documentId,
            createdBy: VUserId,
            ...VRequest.body,
          })
          VSpan.setAttribute('cowrite.share_link.id', VCreated.id)
          return VCreated
        },
      )
      FIncrementShareLinkCreated(VLink.role)
      VRequest.log.info(
        {
          documentId: VRequest.params.documentId,
          userId: VUserId,
          shareLinkId: VLink.id,
          role: VLink.role,
          hasExpiration: VLink.expiresAt !== null,
        },
        'share link created',
      )
      return VReply.status(201).send(VLink)
    },
  )

  VApp.delete(
    '/:linkId',
    {
      preHandler: [FRequireSession, FRequireDocumentRole('owner')],
      schema: {
        tags: ['Sharing'],
        summary: 'Revoke a share link',
        description: 'The link stops giving access right away.',
        params: VShareLinkParamsSchema,
        response: {
          204: z.null().describe('The link was revoked.'),
          ...FErrorResponses({
            400: true,
            401: true,
            403: VForbidden,
            404: 'No document that you can access (`DocumentNotFound`) or no such link in it (`ShareLinkNotFound`).',
          }),
        },
      },
    },
    async (VRequest, VReply) => {
      await FWithSpan(
        'sharing.revoke_link',
        {
          'cowrite.document.id': VRequest.params.documentId,
          'cowrite.share_link.id': VRequest.params.linkId,
        },
        () => FRevokeShareLink(VRequest.params),
      )
      FIncrementShareLinkRevoked()
      VRequest.log.info(
        {
          documentId: VRequest.params.documentId,
          userId: FSessionUser(VRequest).id,
          shareLinkId: VRequest.params.linkId,
        },
        'share link revoked',
      )
      return VReply.status(204).send(null)
    },
  )
}
