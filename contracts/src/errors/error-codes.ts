import { z } from 'zod'

/**
 * Every error code the API can answer with. The HTTP status of each one lives in the
 * API's error catalog; clients switch on the code, never on the message.
 */
export const VErrorCodeSchema = z.enum([
  'InvalidParameters',
  'Unauthorized',
  'Forbidden',
  'RouteNotFound',
  'DocumentNotFound',
  'UserNotFound',
  'SessionNotFound',
  'ShareLinkNotFound',
  'AccountRequired',
  'Conflict',
  'InternalError',
])

export type TErrorCode = z.infer<typeof VErrorCodeSchema>
