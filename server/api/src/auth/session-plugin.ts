import { fromNodeHeaders } from 'better-auth/node'
import type { FastifyRequest } from 'fastify'
import { CAppError } from '../common/errors/app-error'
import { type TAuthSession, VAuth } from './auth'

declare module 'fastify' {
  interface FastifyRequest {
    user?: TAuthSession['user']
    session?: TAuthSession['session']
  }
}

/**
 * `preHandler` for routes that need a logged-in user: loads the session from the cookie into
 * `request.user` and `request.session`, or answers 401 `Unauthorized`.
 */
export async function FRequireSession(VRequest: FastifyRequest): Promise<void> {
  const VSessionData = await VAuth.api.getSession({ headers: fromNodeHeaders(VRequest.headers) })
  if (!VSessionData) throw new CAppError('Unauthorized')

  VRequest.user = VSessionData.user
  VRequest.session = VSessionData.session
}
