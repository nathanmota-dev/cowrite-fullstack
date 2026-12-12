import { context, logs, SeverityNumber, trace } from '@opentelemetry/api'
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks'
import {
  InMemoryLogRecordExporter,
  LoggerProvider,
  SimpleLogRecordProcessor,
} from '@opentelemetry/sdk-logs'
import { InMemorySpanExporter, SimpleSpanProcessor, TracerProvider } from '@opentelemetry/sdk-trace'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { FCreateOtelLogStream } from './otel-log-stream'

describe('FCreateOtelLogStream', () => {
  let VContextManager: AsyncLocalStorageContextManager
  let VTracerProvider: TracerProvider
  let VLogExporter: InMemoryLogRecordExporter
  let VLoggerProvider: LoggerProvider

  beforeEach(() => {
    VContextManager = new AsyncLocalStorageContextManager()
    VContextManager.enable()
    context.setGlobalContextManager(VContextManager)

    VTracerProvider = new TracerProvider({
      spanProcessors: [new SimpleSpanProcessor({ exporter: new InMemorySpanExporter() })],
    })
    trace.setGlobalTracerProvider(VTracerProvider)

    VLogExporter = new InMemoryLogRecordExporter()
    VLoggerProvider = new LoggerProvider({
      processors: [new SimpleLogRecordProcessor({ exporter: VLogExporter })],
    })
    logs.setGlobalLoggerProvider(VLoggerProvider)
  })

  afterEach(async () => {
    await Promise.all([VLoggerProvider.shutdown(), VTracerProvider.shutdown()])
    VContextManager.disable()
    context.disable()
    trace.disable()
    logs.disable()
  })

  it('writes raw JSON to the target stream and emits a trace-correlated OTel LogRecord', () => {
    const VLines: string[] = []
    const VStream = FCreateOtelLogStream({
      write(VChunk: string) {
        VLines.push(VChunk)
      },
    })

    const VTracer = trace.getTracer('test')
    VTracer.startActiveSpan('GET /documents', (VSpan) => {
      const VExpectedContext = VSpan.spanContext()
      VStream.write(
        `${JSON.stringify({
          level: 30,
          time: 1_700_000_000_000,
          msg: 'document created',
          documentId: 'doc-1',
          req: { method: 'POST', url: '/documents', route: '/documents' },
          res: { statusCode: 201 },
          responseTime: 12.345,
        })}\n`,
      )
      VSpan.end()

      const VRecords = VLogExporter.getFinishedLogRecords()
      expect(VLines).toHaveLength(1)
      expect(VRecords).toHaveLength(1)
      expect(VRecords[0]?.body).toBe('document created')
      expect(VRecords[0]?.severityNumber).toBe(SeverityNumber.INFO)
      expect(VRecords[0]?.severityText).toBe('INFO')
      expect(VRecords[0]?.spanContext?.traceId).toBe(VExpectedContext.traceId)
      expect(VRecords[0]?.spanContext?.spanId).toBe(VExpectedContext.spanId)
      expect(VRecords[0]?.attributes).toMatchObject({
        documentId: 'doc-1',
        'http.request.method': 'POST',
        'http.route': '/documents',
        'http.response.status_code': 201,
        'http.response.duration_ms': 12.35,
      })
    })
  })

  it('maps error levels and tolerates non-JSON input without throwing', () => {
    const VLines: string[] = []
    const VStream = FCreateOtelLogStream({
      write(VChunk: string) {
        VLines.push(VChunk)
      },
    })

    VStream.write('not json\n')
    VStream.write(
      `${JSON.stringify({
        level: 50,
        time: 1_700_000_000_000,
        msg: 'unhandled request error',
        err: { type: 'Error', message: 'boom', stack: 'Error: boom' },
      })}\n`,
    )

    expect(VLines).toHaveLength(2)
    const VRecords = VLogExporter.getFinishedLogRecords()
    expect(VRecords).toHaveLength(1)
    expect(VRecords[0]?.severityNumber).toBe(SeverityNumber.ERROR)
    expect(VRecords[0]?.attributes).toMatchObject({
      'error.type': 'Error',
      'error.message': 'boom',
    })
  })
})
