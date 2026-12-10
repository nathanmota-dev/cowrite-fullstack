import type { TErrorCode } from '@cowrite/contracts'
import { VErrorCatalog } from './error-catalog'

/**
 * An expected failure. Throw it from a route or service and the error handler answers
 * with the catalog's status and the standard error body.
 */
export class CAppError extends Error {
  readonly VCode: TErrorCode
  readonly VStatus: number

  constructor(VCode: TErrorCode, VMessage?: string) {
    const VDefinition = VErrorCatalog[VCode]
    super(VMessage ?? VDefinition.message)
    this.name = 'AppError'
    this.VCode = VCode
    this.VStatus = VDefinition.status
  }
}
