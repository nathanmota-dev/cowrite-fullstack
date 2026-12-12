import { tracingChannel } from 'node:diagnostics_channel'
import { metrics, SpanKind, SpanStatusCode, trace } from '@opentelemetry/api'
import {
  AggregationTemporality,
  InMemoryMetricExporter,
  MeterProvider,
  PeriodicExportingMetricReader,
} from '@opentelemetry/sdk-metrics'
import { InMemorySpanExporter, SimpleSpanProcessor, TracerProvider } from '@opentelemetry/sdk-trace'
import {
  ATTR_DB_NAMESPACE,
  ATTR_DB_OPERATION_NAME,
  ATTR_DB_QUERY_TEXT,
  ATTR_DB_RESPONSE_STATUS_CODE,
  ATTR_DB_SYSTEM_NAME,
  ATTR_SERVER_ADDRESS,
  ATTR_SERVER_PORT,
} from '@opentelemetry/semantic-conventions'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { FRegisterPostgresInstrumentation } from './postgres-instrumentation'

describe('FRegisterPostgresInstrumentation', () => {
  let VSpanExporter: InMemorySpanExporter
  let VTracerProvider: TracerProvider
  let VMetricExporter: InMemoryMetricExporter
  let VMetricReader: PeriodicExportingMetricReader
  let VMeterProvider: MeterProvider
  let FUnsubscribe: () => void

  beforeEach(() => {
    VSpanExporter = new InMemorySpanExporter()
    VTracerProvider = new TracerProvider({
      spanProcessors: [new SimpleSpanProcessor({ exporter: VSpanExporter })],
    })
    trace.setGlobalTracerProvider(VTracerProvider)

    VMetricExporter = new InMemoryMetricExporter(AggregationTemporality.CUMULATIVE)
    VMetricReader = new PeriodicExportingMetricReader({
      exporter: VMetricExporter,
      exportIntervalMillis: 60_000,
    })
    VMeterProvider = new MeterProvider({ readers: [VMetricReader] })
    metrics.setGlobalMeterProvider(VMeterProvider)

    FUnsubscribe = FRegisterPostgresInstrumentation()
  })

  afterEach(async () => {
    FUnsubscribe()
    await Promise.all([VTracerProvider.shutdown(), VMeterProvider.shutdown()])
    trace.disable()
    metrics.disable()
  })

  it('creates a CLIENT span and duration metric for parameterized postgres:query events', async () => {
    const VChannel = tracingChannel('postgres:query')
    const VContext = {
      query: 'select "id", "title" from "documents" where "id" = $1',
      database: 'neondb',
      host: 'ep-demo.neon.tech',
      port: 5432,
      command: null as string | null,
      count: null as number | null,
    }

    VChannel.start.publish(VContext)
    VContext.command = 'SELECT'
    VContext.count = 1
    VChannel.asyncEnd.publish(VContext)

    const VSpans = VSpanExporter.getFinishedSpans()
    expect(VSpans).toHaveLength(1)
    expect(VSpans[0]?.name).toBe('SELECT documents')
    expect(VSpans[0]?.kind).toBe(SpanKind.CLIENT)
    expect(VSpans[0]?.attributes).toMatchObject({
      [ATTR_DB_SYSTEM_NAME]: 'postgresql',
      [ATTR_DB_OPERATION_NAME]: 'SELECT',
      [ATTR_DB_NAMESPACE]: 'neondb',
      [ATTR_DB_QUERY_TEXT]: 'select "id", "title" from "documents" where "id" = $1',
      [ATTR_SERVER_ADDRESS]: 'ep-demo.neon.tech',
      [ATTR_SERVER_PORT]: 5432,
    })

    await VMetricReader.forceFlush()
    const VMetricNames = VMetricExporter.getMetrics()
      .flatMap((VResourceMetrics) => VResourceMetrics.scopeMetrics)
      .flatMap((VScopeMetrics) => VScopeMetrics.metrics)
      .map((VMetric) => VMetric.descriptor.name)
    expect(VMetricNames).toContain('db.client.operation.duration')
  })

  it('records exception and SQLSTATE code when a query fails', () => {
    const VChannel = tracingChannel('postgres:query')
    const VDbError = Object.assign(new Error('duplicate key value'), { code: '23505' })
    const VContext = {
      query: 'insert into "document_members" ("document_id", "user_id") values ($1, $2)',
      database: 'neondb',
      host: 'localhost',
      port: 5432,
      error: VDbError,
    }

    VChannel.start.publish(VContext)
    VChannel.error.publish(VContext)
    VChannel.asyncEnd.publish(VContext)

    const VSpans = VSpanExporter.getFinishedSpans()
    expect(VSpans).toHaveLength(1)
    expect(VSpans[0]?.name).toBe('INSERT document_members')
    expect(VSpans[0]?.status).toEqual({
      code: SpanStatusCode.ERROR,
      message: 'duplicate key value',
    })
    expect(VSpans[0]?.attributes[ATTR_DB_RESPONSE_STATUS_CODE]).toBe('23505')
    expect(VSpans[0]?.events.some((VEvent) => VEvent.name === 'exception')).toBe(true)
  })
})
