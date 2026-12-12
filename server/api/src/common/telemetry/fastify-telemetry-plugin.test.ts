import {
  context,
  logs,
  metrics,
  propagation,
  SpanKind,
  SpanStatusCode,
  trace,
} from '@opentelemetry/api'
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks'
import { W3CTraceContextPropagator } from '@opentelemetry/core'
import {
  InMemoryLogRecordExporter,
  LoggerProvider,
  SimpleLogRecordProcessor,
} from '@opentelemetry/sdk-logs'
import {
  AggregationTemporality,
  InMemoryMetricExporter,
  MeterProvider,
  PeriodicExportingMetricReader,
} from '@opentelemetry/sdk-metrics'
import { InMemorySpanExporter, SimpleSpanProcessor, TracerProvider } from '@opentelemetry/sdk-trace'
import {
  ATTR_HTTP_REQUEST_METHOD,
  ATTR_HTTP_RESPONSE_STATUS_CODE,
  ATTR_HTTP_ROUTE,
  ATTR_URL_PATH,
} from '@opentelemetry/semantic-conventions'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { FBuildApp } from '../../app'
import { CAppError } from '../errors/app-error'
import { VLoggerOptions } from '../logging/logger-options'
import { FCreateOtelLogStream } from './otel-log-stream'
import { FWithSpan } from './spans'

describe('FRegisterTelemetry', () => {
  let VContextManager: AsyncLocalStorageContextManager
  let VSpanExporter: InMemorySpanExporter
  let VTracerProvider: TracerProvider
  let VLogExporter: InMemoryLogRecordExporter
  let VLoggerProvider: LoggerProvider
  let VMetricExporter: InMemoryMetricExporter
  let VMetricReader: PeriodicExportingMetricReader
  let VMeterProvider: MeterProvider

  beforeEach(() => {
    VContextManager = new AsyncLocalStorageContextManager()
    VContextManager.enable()
    context.setGlobalContextManager(VContextManager)
    propagation.setGlobalPropagator(new W3CTraceContextPropagator())

    VSpanExporter = new InMemorySpanExporter()
    VTracerProvider = new TracerProvider({
      spanProcessors: [new SimpleSpanProcessor({ exporter: VSpanExporter })],
    })
    trace.setGlobalTracerProvider(VTracerProvider)

    VLogExporter = new InMemoryLogRecordExporter()
    VLoggerProvider = new LoggerProvider({
      processors: [new SimpleLogRecordProcessor({ exporter: VLogExporter })],
    })
    logs.setGlobalLoggerProvider(VLoggerProvider)

    VMetricExporter = new InMemoryMetricExporter(AggregationTemporality.CUMULATIVE)
    VMetricReader = new PeriodicExportingMetricReader({
      exporter: VMetricExporter,
      exportIntervalMillis: 60_000,
    })
    VMeterProvider = new MeterProvider({ readers: [VMetricReader] })
    metrics.setGlobalMeterProvider(VMeterProvider)
  })

  afterEach(async () => {
    await Promise.all([
      VTracerProvider.shutdown(),
      VLoggerProvider.shutdown(),
      VMeterProvider.shutdown(),
    ])
    VContextManager.disable()
    context.disable()
    propagation.disable()
    trace.disable()
    logs.disable()
    metrics.disable()
  })

  it('creates a SERVER span, links child spans and correlates every Pino log with trace_id', async () => {
    const VLines: string[] = []
    const VApp = FBuildApp({
      logger: {
        ...VLoggerOptions,
        stream: FCreateOtelLogStream({
          write(VChunk: string) {
            VLines.push(VChunk)
          },
        }),
      },
    })

    VApp.get('/test/traced/:itemId', async (VRequest) => {
      await FWithSpan('test.work', { 'test.item': 'ok' }, async () => {
        VRequest.log.info({ itemId: '123' }, 'doing traced work')
      })
      return { ok: true }
    })

    await VApp.ready()
    const VIncomingTraceId = '4bf92f3577b34da6a3ce929d0e0e4736'
    const VResponse = await VApp.inject({
      method: 'GET',
      url: '/test/traced/123?link=super-secret-link-token',
      headers: {
        traceparent: `00-${VIncomingTraceId}-00f067aa0ba902b7-01`,
      },
    })
    await VApp.close()

    expect(VResponse.statusCode).toBe(200)

    const VSpans = VSpanExporter.getFinishedSpans()
    expect(VSpans).toHaveLength(2)

    const VChild = VSpans.find((VSpan) => VSpan.name === 'test.work')
    const VServer = VSpans.find((VSpan) => VSpan.kind === SpanKind.SERVER)

    expect(VServer).toBeDefined()
    expect(VChild).toBeDefined()
    expect(VServer?.name).toBe('GET /test/traced/:itemId')
    expect(VServer?.spanContext().traceId).toBe(VIncomingTraceId)
    expect(VChild?.spanContext().traceId).toBe(VIncomingTraceId)
    expect(VChild?.parentSpanContext?.spanId).toBe(VServer?.spanContext().spanId)
    expect(VServer?.attributes).toMatchObject({
      [ATTR_HTTP_REQUEST_METHOD]: 'GET',
      [ATTR_HTTP_ROUTE]: '/test/traced/:itemId',
      [ATTR_URL_PATH]: '/test/traced/123',
      [ATTR_HTTP_RESPONSE_STATUS_CODE]: 200,
    })

    // Every log (incoming, handler, completed) must share the incoming trace_id and hide `?link=`.
    const VJsonLines = VLines.map((VLine) => JSON.parse(VLine) as Record<string, unknown>)
    expect(VJsonLines.map((VLine) => VLine.msg)).toEqual([
      'incoming request',
      'doing traced work',
      'request completed',
    ])
    for (const VLine of VJsonLines) {
      expect(VLine.trace_id).toBe(VIncomingTraceId)
      expect(VLine.span_id).toBeTypeOf('string')
    }
    expect(VLines.join('')).not.toContain('super-secret-link-token')

    const VLogRecords = VLogExporter.getFinishedLogRecords()
    expect(VLogRecords).toHaveLength(3)
    for (const VRecord of VLogRecords) {
      expect(VRecord.spanContext?.traceId).toBe(VIncomingTraceId)
    }

    await VMetricReader.forceFlush()
    const VMetricNames = VMetricExporter.getMetrics()
      .flatMap((VResourceMetrics) => VResourceMetrics.scopeMetrics)
      .flatMap((VScopeMetrics) => VScopeMetrics.metrics)
      .map((VMetric) => VMetric.descriptor.name)
    expect(VMetricNames).toContain('http.server.request.duration')
    expect(VMetricNames).toContain('http.server.active_requests')
  })

  it('skips traces for /health while still recording HTTP metrics', async () => {
    const VApp = FBuildApp({ logger: false })
    await VApp.ready()

    const VResponse = await VApp.inject({ method: 'GET', url: '/health' })
    await VApp.close()

    expect(VResponse.statusCode).toBe(200)
    expect(VSpanExporter.getFinishedSpans()).toHaveLength(0)

    await VMetricReader.forceFlush()
    const VMetricNames = VMetricExporter.getMetrics()
      .flatMap((VResourceMetrics) => VResourceMetrics.scopeMetrics)
      .flatMap((VScopeMetrics) => VScopeMetrics.metrics)
      .map((VMetric) => VMetric.descriptor.name)
    expect(VMetricNames).toContain('http.server.request.duration')
  })

  it('keeps 4xx CAppError spans UNSET with cowrite.error.code and marks 5xx spans as ERROR', async () => {
    const VApp = FBuildApp({ logger: false })
    VApp.get('/test/forbidden', async () => {
      throw new CAppError('Forbidden')
    })
    VApp.get('/test/boom', async () => {
      throw new Error('unexpected failure')
    })
    await VApp.ready()

    const VForbidden = await VApp.inject({ method: 'GET', url: '/test/forbidden' })
    const VBoom = await VApp.inject({ method: 'GET', url: '/test/boom' })
    await VApp.close()

    expect(VForbidden.statusCode).toBe(403)
    expect(VBoom.statusCode).toBe(500)

    const VSpans = VSpanExporter.getFinishedSpans()
    const VForbiddenSpan = VSpans.find((VSpan) => VSpan.name === 'GET /test/forbidden')
    const VBoomSpan = VSpans.find((VSpan) => VSpan.name === 'GET /test/boom')

    expect(VForbiddenSpan?.status.code).toBe(SpanStatusCode.UNSET)
    expect(VForbiddenSpan?.attributes['cowrite.error.code']).toBe('Forbidden')

    expect(VBoomSpan?.status.code).toBe(SpanStatusCode.ERROR)
    expect(VBoomSpan?.attributes['cowrite.error.code']).toBe('InternalError')
    expect(VBoomSpan?.events.some((VEvent) => VEvent.name === 'exception')).toBe(true)
  })

  it('normalizes 404 routes to UNMATCHED with cowrite.error.code = RouteNotFound', async () => {
    const VApp = FBuildApp({ logger: false })
    await VApp.ready()

    const VResponse = await VApp.inject({
      method: 'GET',
      url: '/does-not-exist/abc?token=top-secret',
    })
    await VApp.close()

    expect(VResponse.statusCode).toBe(404)
    const VSpans = VSpanExporter.getFinishedSpans()
    expect(VSpans).toHaveLength(1)
    expect(VSpans[0]?.name).toBe('GET UNMATCHED')
    expect(VSpans[0]?.attributes).toMatchObject({
      [ATTR_HTTP_ROUTE]: 'UNMATCHED',
      [ATTR_URL_PATH]: '/does-not-exist/abc',
      [ATTR_HTTP_RESPONSE_STATUS_CODE]: 404,
      'cowrite.error.code': 'RouteNotFound',
    })
  })
})
