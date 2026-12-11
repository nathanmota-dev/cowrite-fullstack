import { fromNodeHeaders } from 'better-auth/node'
import type { FastifyPluginAsync } from 'fastify'
import { VAuth } from './auth'

/**
 * Hands every `/api/auth/*` request to Better Auth. These routes answer and document
 * themselves the Better Auth way (its error body and its own OpenAPI source), not with the
 * project's error format. Hidden from the API's OpenAPI: the Auth source documents them.
 */
export const FAuthRoutes: FastifyPluginAsync = async (VApp) => {
  VApp.route({
    method: ['GET', 'POST'],
    url: '/api/auth/*',
    schema: { hide: true },
    async handler(VRequest, VReply) {
      const VUrl = new URL(VRequest.url, FBaseUrl(VRequest.protocol, VRequest.host))
      const VHasBody = VRequest.body !== undefined && VRequest.body !== null
      const VResponse = await VAuth.handler(
        new Request(VUrl, {
          method: VRequest.method,
          headers: fromNodeHeaders(VRequest.headers),
          ...(VHasBody ? { body: JSON.stringify(VRequest.body) } : {}),
        }),
      )

      VReply.status(VResponse.status)
      VResponse.headers.forEach((VValue, VKey) => {
        if (VKey !== 'set-cookie') VReply.header(VKey, VValue)
      })
      // One header per cookie: setting `set-cookie` in the loop above would keep only the last.
      const VCookies = VResponse.headers.getSetCookie()
      if (VCookies.length > 0) VReply.header('set-cookie', VCookies)

      return VReply.send(VResponse.body ? await VResponse.text() : null)
    },
  })
}

function FBaseUrl(VProtocol: string, VHost: string): string {
  return `${VProtocol}://${VHost}`
}
