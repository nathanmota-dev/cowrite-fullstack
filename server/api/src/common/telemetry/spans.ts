import {
  type Attributes,
  type Span,
  SpanKind,
  SpanStatusCode,
  type Tracer,
  trace,
} from '@opentelemetry/api'
import { CAppError } from '../errors/app-error'

const VTracerName = 'cowrite-api'

export function FGetTracer(): Tracer {
  return trace.getTracer(VTracerName)
}

/**
 * Runs an operation inside an `INTERNAL` OpenTelemetry child span.
 * Expected client errors (`CAppError` 4xx) annotate `cowrite.error.code` without marking the span
 * as a server error; unexpected exceptions record the exception and mark `SpanStatusCode.ERROR`.
 */
export async function FWithSpan<TResult>(
  VName: string,
  VAttributes: Attributes,
  VFn: (VSpan: Span) => Promise<TResult> | TResult,
): Promise<TResult> {
  return FGetTracer().startActiveSpan(
    VName,
    { kind: SpanKind.INTERNAL, attributes: VAttributes },
    async (VSpan) => {
      try {
        return await VFn(VSpan)
      } catch (VError) {
        if (VError instanceof CAppError) {
          VSpan.setAttribute('cowrite.error.code', VError.VCode)
        } else {
          const VErr = VError instanceof Error ? VError : new Error(String(VError))
          VSpan.recordException(VErr)
          VSpan.setStatus({ code: SpanStatusCode.ERROR, message: VErr.message })
        }
        throw VError
      } finally {
        VSpan.end()
      }
    },
  )
}
