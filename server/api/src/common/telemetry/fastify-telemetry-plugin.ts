import {
  context,
  propagation,
  type Span,
  SpanKind,
  SpanStatusCode,
  trace,
} from '@opentelemetry/api'
import {
  ATTR_HTTP_REQUEST_METHOD,
  ATTR_HTTP_RESPONSE_STATUS_CODE,
  ATTR_HTTP_ROUTE,
  ATTR_NETWORK_PEER_ADDRESS,
  ATTR_SERVER_ADDRESS,
  ATTR_URL_PATH,
  ATTR_URL_SCHEME,
} from '@opentelemetry/semantic-conventions'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import fp from 'fastify-plugin'
import { FAdjustActiveRequests, FRecordHttpRequestDuration } from './metrics'
import {
  FExtractPathname,
  FRedactSensitiveUrl,
  FResolveRouteTemplate,
  FShouldIgnoreTrace,
} from './route-normalizer'
import { FGetTracer } from './spans'

interface IRequestTelemetryState {
  startTime: number
  method: string
  route: string
  span: Span | null
  ended: boolean
}

const VRequestStates = new WeakMap<FastifyRequest, IRequestTelemetryState>()

/**
 * Returns the active HTTP `SERVER` span created by `FRegisterTelemetry` for `VRequest`, if any.
 */
export function FGetRequestSpan(VRequest: FastifyRequest): Span | undefined {
  return VRequestStates.get(VRequest)?.span ?? undefined
}

/**
 * Fastify telemetry plugin:
 * - creates one `SERVER` span per request (excluding `/health`, `/docs` and Better Auth OpenAPI);
 * - propagates the span via `AsyncLocalStorage` across every hook, handler, SQL query and Pino log;
 * - emits `incoming request` and `request completed` logs inside the active span context;
 * - records `http.server.request.duration` and `http.server.active_requests` metrics for all routes.
 *
 * Registered first in `FBuildApp` with `disableRequestLogging: true`.
 */
async function FTelemetryPlugin(VApp: FastifyInstance) {
  VApp.addHook('onRequest', (VRequest, _VReply, VDone) => {
    const VStartTime = performance.now()
    const VMethod = VRequest.method
    const VPathname = FExtractPathname(VRequest.url)
    const VRoute = FResolveRouteTemplate(VRequest.routeOptions?.url, VPathname)

    FAdjustActiveRequests(1, VMethod)

    if (FShouldIgnoreTrace(VPathname)) {
      VRequestStates.set(VRequest, {
        startTime: VStartTime,
        method: VMethod,
        route: VRoute,
        span: null,
        ended: false,
      })
      VRequest.log.info({ req: VRequest }, 'incoming request')
      VDone()
      return
    }

    const VParentContext = propagation.extract(context.active(), VRequest.headers)
    const VRedactedPath = FRedactSensitiveUrl(VPathname)
    const VSpan = FGetTracer().startSpan(
      `${VMethod} ${VRoute}`,
      {
        kind: SpanKind.SERVER,
        attributes: {
          [ATTR_HTTP_REQUEST_METHOD]: VMethod,
          [ATTR_HTTP_ROUTE]: VRoute,
          [ATTR_URL_PATH]: VRedactedPath,
          [ATTR_URL_SCHEME]: VRequest.protocol,
          ...(VRequest.hostname ? { [ATTR_SERVER_ADDRESS]: VRequest.hostname } : {}),
          ...(VRequest.ip ? { [ATTR_NETWORK_PEER_ADDRESS]: VRequest.ip } : {}),
        },
      },
      VParentContext,
    )

    VRequestStates.set(VRequest, {
      startTime: VStartTime,
      method: VMethod,
      route: VRoute,
      span: VSpan,
      ended: false,
    })

    const VRequestContext = trace.setSpan(VParentContext, VSpan)
    // Calling `VDone()` inside `context.with` keeps the active span bound across Fastify's
    // entire request lifecycle (preHandlers, handler, Drizzle/postgres queries and Pino logs).
    context.with(VRequestContext, () => {
      VRequest.log.info({ req: VRequest }, 'incoming request')
      VDone()
    })
  })

  VApp.addHook('onResponse', (VRequest, VReply, VDone) => {
    const VState = VRequestStates.get(VRequest)
    if (!VState || VState.ended) {
      VDone()
      return
    }
    VState.ended = true

    const VPathname = FExtractPathname(VRequest.url)
    const VRoute = FResolveRouteTemplate(VRequest.routeOptions?.url, VPathname)
    const VDurationSeconds = (performance.now() - VState.startTime) / 1000

    FAdjustActiveRequests(-1, VState.method)
    FRecordHttpRequestDuration({
      durationSeconds: VDurationSeconds,
      method: VState.method,
      route: VRoute,
      statusCode: VReply.statusCode,
    })

    if (VState.span) {
      if (VRoute !== VState.route) {
        VState.span.setAttribute(ATTR_HTTP_ROUTE, VRoute)
        VState.span.updateName(`${VState.method} ${VRoute}`)
      }
      VState.span.setAttribute(ATTR_HTTP_RESPONSE_STATUS_CODE, VReply.statusCode)
      if (VReply.statusCode >= 500) {
        VState.span.setStatus({ code: SpanStatusCode.ERROR })
      }

      const VSpan = VState.span
      context.with(trace.setSpan(context.active(), VSpan), () => {
        VReply.log.info({ res: VReply, responseTime: VReply.elapsedTime }, 'request completed')
      })
      VSpan.end()
    } else {
      VReply.log.info({ res: VReply, responseTime: VReply.elapsedTime }, 'request completed')
    }

    VDone()
  })

  VApp.addHook('onRequestAbort', (VRequest, VDone) => {
    const VState = VRequestStates.get(VRequest)
    if (VState && !VState.ended) {
      VState.ended = true
      FAdjustActiveRequests(-1, VState.method)
      if (VState.span) {
        VState.span.setAttribute('http.request.aborted', true)
        VState.span.end()
      }
    }
    VDone()
  })
}

export const FRegisterTelemetry = fp(FTelemetryPlugin, { name: 'telemetry' })
