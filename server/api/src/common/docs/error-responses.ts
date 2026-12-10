import { VErrorResponseSchema } from '@cowrite/contracts'

const VErrorDescriptions = {
  400: 'Invalid fields (`InvalidParameters`).',
  401: 'Authentication is required (`Unauthorized`).',
  403: 'Not allowed to perform this action (`Forbidden`).',
  404: 'Resource not found.',
  409: 'Conflicts with the current state.',
} as const

export type TDocumentedErrorStatus = keyof typeof VErrorDescriptions

/**
 * Documents the error responses of a route, all with the standard error body. Pass a
 * description to name the route's own error codes, e.g. `{ 404: 'No user (`UserNotFound`).' }`.
 */
export function FErrorResponses(VStatuses: Partial<Record<TDocumentedErrorStatus, string | true>>) {
  const VResponses: Partial<Record<TDocumentedErrorStatus, typeof VErrorResponseSchema>> = {}
  for (const [VKey, VDescription] of Object.entries(VStatuses)) {
    const VStatus = Number(VKey) as TDocumentedErrorStatus
    VResponses[VStatus] = VErrorResponseSchema.describe(
      VDescription === true ? VErrorDescriptions[VStatus] : VDescription,
    )
  }
  return VResponses
}
