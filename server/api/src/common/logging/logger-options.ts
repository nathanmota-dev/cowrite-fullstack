import { isSpanContextValid, trace } from '@opentelemetry/api'
import type { FastifyRequest } from 'fastify'
import pino from 'pino'
import { VEnv } from '../../config/env'
import { FCreateOtelLogStream } from '../telemetry/otel-log-stream'
import {
  FExtractPathname,
  FRedactSensitiveUrl,
  FResolveRouteTemplate,
} from '../telemetry/route-normalizer'

/**
 * Hides sensitive tokens in a URL (`?link=`, `?token=` and `/api/auth/reset-password/<token>`):
 * share link tokens and auth tokens must never appear in logs or traces.
 */
export function FRedactLinkToken(VUrl: string): string {
  return FRedactSensitiveUrl(VUrl)
}

/**
 * Fastify's structured Pino logger config:
 * - injects active OpenTelemetry `trace_id`, `span_id` and `trace_flags` into every log line;
 * - redacts share link and auth tokens from request URLs and sensitive fields defensively.
 */
export const VLoggerOptions = {
  level: VEnv.LOG_LEVEL,
  mixin() {
    const VSpanContext = trace.getActiveSpan()?.spanContext()
    if (!VSpanContext || !isSpanContextValid(VSpanContext)) return {}
    // OpenTelemetry / Loki standard field names require snake_case.
    return {
      // biome-ignore lint/style/useNamingConvention: OTel/Loki trace correlation field name
      trace_id: VSpanContext.traceId,
      // biome-ignore lint/style/useNamingConvention: OTel/Loki trace correlation field name
      span_id: VSpanContext.spanId,
      // biome-ignore lint/style/useNamingConvention: OTel/Loki trace correlation field name
      trace_flags: VSpanContext.traceFlags === 1 ? '01' : '00',
    }
  },
  redact: {
    paths: [
      'req.headers.cookie',
      'req.headers.authorization',
      '*.password',
      '*.newPassword',
      '*.token',
      '*.tokenHash',
    ],
    censor: '[redacted]',
  },
  serializers: {
    req: (VRequest: FastifyRequest) => ({
      method: VRequest.method,
      url: FRedactSensitiveUrl(VRequest.url),
      route: FResolveRouteTemplate(VRequest.routeOptions?.url, FExtractPathname(VRequest.url)),
      host: VRequest.host,
      remoteAddress: VRequest.ip,
      remotePort: VRequest.socket?.remotePort,
    }),
  },
}

/**
 * Fastify logger options wired to both stdout and the OpenTelemetry log pipeline.
 */
export function FCreateLoggerOptions() {
  return {
    ...VLoggerOptions,
    stream: FCreateOtelLogStream(),
  }
}

/**
 * Shared structured logger for non-request contexts (background email dispatch, process lifecycle).
 * Silent in `test` to keep test output clean.
 */
export const VAppLogger = pino(
  {
    ...VLoggerOptions,
    level: VEnv.NODE_ENV === 'test' ? 'silent' : VEnv.LOG_LEVEL,
  },
  FCreateOtelLogStream(),
)
