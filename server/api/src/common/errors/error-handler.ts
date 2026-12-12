import type { TErrorCode, TErrorResponse } from '@cowrite/contracts'
import { SpanStatusCode, trace } from '@opentelemetry/api'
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
  const VSpan = trace.getActiveSpan()

  if (hasZodFastifySchemaValidationErrors(VError)) {
    const VErrors: Record<string, string[]> = {}
    for (const VIssue of VError.validation) {
      const VField =
        VIssue.instancePath.replace(/^\//, '').replaceAll('/', '.') ||
        (VError.validationContext ?? 'body')
      VErrors[VField] = [...(VErrors[VField] ?? []), VIssue.message ?? 'Invalid value.']
    }
    VSpan?.setAttribute('cowrite.error.code', 'InvalidParameters')
    VRequest.log.warn(
      {
        errorCode: 'InvalidParameters',
        statusCode: 400,
        invalidFields: Object.keys(VErrors),
        userId: VRequest.user?.id,
      },
      'request validation failed',
    )
    return VReply.status(400).send({ ...FErrorBody('InvalidParameters'), errors: VErrors })
  }

  if (VError instanceof CAppError) {
    VSpan?.setAttribute('cowrite.error.code', VError.VCode)
    VRequest.log.warn(
      {
        errorCode: VError.VCode,
        statusCode: VError.VStatus,
        userId: VRequest.user?.id,
      },
      'request failed with application error',
    )
    return VReply.status(VError.VStatus).send(FErrorBody(VError.VCode, VError.message))
  }

  VSpan?.setAttribute('cowrite.error.code', 'InternalError')
  VSpan?.recordException(VError)
  VSpan?.setStatus({ code: SpanStatusCode.ERROR, message: VError.message })
  VRequest.log.error(
    { err: VError, errorCode: 'InternalError', userId: VRequest.user?.id },
    'unhandled request error',
  )
  return VReply.status(500).send(FErrorBody('InternalError'))
}

export function FNotFoundHandler(_VRequest: FastifyRequest, VReply: FastifyReply) {
  trace.getActiveSpan()?.setAttribute('cowrite.error.code', 'RouteNotFound')
  return VReply.status(404).send(FErrorBody('RouteNotFound'))
}
