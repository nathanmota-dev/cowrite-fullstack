import type { FastifyRequest } from 'fastify'

/**
 * Hides the share link token of a URL (`?link=`): it gives access to the document, and only its
 * hash may be stored.
 */
export function FRedactLinkToken(VUrl: string): string {
  return VUrl.replace(/([?&]link=)[^&#]*/gi, '$1[redacted]')
}

/** Fastify's default request log, without the share link token. */
export const VLoggerOptions = {
  serializers: {
    req: (VRequest: FastifyRequest) => ({
      method: VRequest.method,
      url: FRedactLinkToken(VRequest.url),
      host: VRequest.host,
      remoteAddress: VRequest.ip,
      remotePort: VRequest.socket?.remotePort,
    }),
  },
}
