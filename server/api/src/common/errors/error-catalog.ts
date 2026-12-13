import type { TErrorCode } from '@cowrite/contracts'

export interface IErrorDefinition {
  status: number
  message: string
}

/**
 * The only place that knows the HTTP status and default message of each error code.
 */
export const VErrorCatalog: Record<TErrorCode, IErrorDefinition> = {
  InvalidParameters: { status: 400, message: 'One or more fields are invalid.' },
  Unauthorized: { status: 401, message: 'Authentication is required.' },
  Forbidden: { status: 403, message: 'You are not allowed to perform this action.' },
  RouteNotFound: { status: 404, message: 'Route not found.' },
  DocumentNotFound: { status: 404, message: 'Document not found.' },
  UserNotFound: { status: 404, message: 'User not found.' },
  SessionNotFound: { status: 404, message: 'Session not found.' },
  ShareLinkNotFound: { status: 404, message: 'Share link not found.' },
  AccountRequired: { status: 403, message: 'This action requires an account.' },
  Conflict: { status: 409, message: 'The request conflicts with the current state.' },
  InternalError: { status: 500, message: 'An unexpected error occurred.' },
}
