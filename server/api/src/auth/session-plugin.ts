import { fromNodeHeaders } from 'better-auth/node'
import type { FastifyRequest } from 'fastify'
import { CAppError } from '../common/errors/app-error'
import { FGetRequestSpan } from '../common/telemetry/fastify-telemetry-plugin'
import { FWithSpan } from '../common/telemetry/spans'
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
  const VSessionData = await FWithSpan('auth.require_session', {}, async (VSpan) => {
    const VLoaded = await VAuth.api.getSession({ headers: fromNodeHeaders(VRequest.headers) })
    if (!VLoaded) throw new CAppError('Unauthorized')

    const VUserAttributes = {
      'cowrite.user.id': VLoaded.user.id,
      'cowrite.user.is_anonymous': Boolean(VLoaded.user.isAnonymous),
      'cowrite.user.role': VLoaded.user.role ?? 'user',
    }
    VSpan.setAttributes(VUserAttributes)
    FGetRequestSpan(VRequest)?.setAttributes(VUserAttributes)
    return VLoaded
  })

  VRequest.user = VSessionData.user
  VRequest.session = VSessionData.session
}

/**
 * `preHandler` for what a guest (anonymous session of a share link) cannot do. Runs after
 * `FRequireSession`; answers 403 `AccountRequired`.
 */
export async function FRequireAccount(VRequest: FastifyRequest): Promise<void> {
  if (!VRequest.user) throw new CAppError('Unauthorized')
  if (VRequest.user.isAnonymous) throw new CAppError('AccountRequired')
}

/**
 * `preHandler` for the admin area. Runs after `FRequireSession`; answers 403 `Forbidden` to
 * everyone without the global `admin` role.
 */
export async function FRequireAdmin(VRequest: FastifyRequest): Promise<void> {
  if (!VRequest.user) throw new CAppError('Unauthorized')
  if (VRequest.user.isAnonymous || VRequest.user.role !== 'admin') throw new CAppError('Forbidden')
}

/**
 * The user loaded by `FRequireSession`, for the handlers that run after it.
 */
export function FSessionUser(VRequest: FastifyRequest): TAuthSession['user'] {
  if (!VRequest.user) throw new Error('FRequireSession must run before this handler')
  return VRequest.user
}
