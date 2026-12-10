import type { TErrorCode, TErrorResponse } from '@cowrite/contracts'
import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify'
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod'
import { CAppError } from './app-error'
import { VErrorCatalog } from './error-catalog'

/**
 * Builds the standard error body for a code, with the catalog's message by default.
 */
export function FErrorBody(VCode: TErrorCode, VMessage?: string): TErrorResponse {
  return { code: VCode, message: VMessage ?? VErrorCatalog[VCode].message }
}

/**
 * Turns every thrown error into the standard error body:
 * request validation -> 400 `InvalidParameters` with `errors` per field,
 * `CAppError` -> its catalog status, anything else -> 500 `InternalError` (logged, message hidden).
 */
export function FErrorHandler(
  VError: FastifyError,
  VRequest: FastifyRequest,
  VReply: FastifyReply,
) {
  if (hasZodFastifySchemaValidationErrors(VError)) {
    const VErrors: Record<string, string[]> = {}
    for (const VIssue of VError.validation) {
      const VField =
        VIssue.instancePath.replace(/^\//, '').replaceAll('/', '.') ||
        (VError.validationContext ?? 'body')
      VErrors[VField] = [...(VErrors[VField] ?? []), VIssue.message ?? 'Invalid value.']
    }
    return VReply.status(400).send({ ...FErrorBody('InvalidParameters'), errors: VErrors })
  }

  if (VError instanceof CAppError) {
    return VReply.status(VError.VStatus).send(FErrorBody(VError.VCode, VError.message))
  }

  VRequest.log.error(VError)
  return VReply.status(500).send(FErrorBody('InternalError'))
}

export function FNotFoundHandler(_VRequest: FastifyRequest, VReply: FastifyReply) {
  return VReply.status(404).send(FErrorBody('RouteNotFound'))
}
