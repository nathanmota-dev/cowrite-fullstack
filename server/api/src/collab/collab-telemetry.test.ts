import type { TCreatedShareLinkResponse, TDocumentResponse } from '@cowrite/contracts'
import { metrics, trace } from '@opentelemetry/api'
import {
  AggregationTemporality,
  InMemoryMetricExporter,
  MeterProvider,
  PeriodicExportingMetricReader,
} from '@opentelemetry/sdk-metrics'
import { InMemorySpanExporter, SimpleSpanProcessor, TracerProvider } from '@opentelemetry/sdk-trace'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FBuildApp } from '../app'
import { VLoggerOptions } from '../common/logging/logger-options'
import { FCreateGuest, FCreateSignedInUser, FPostJson } from '../test/auth-helpers'
import { FConnect, FListen, FRefusedStatus } from '../test/collab-helpers'
import { FResetDatabase } from '../test/database'

vi.mock('../lib/email/send-email', () => ({ FSendEmail: vi.fn(async () => {}) }))

describe('collab telemetry', () => {
  const VSpanExporter = new InMemorySpanExporter()
  const VTracerProvider = new TracerProvider({
    spanProcessors: [new SimpleSpanProcessor({ exporter: VSpanExporter })],
  })
  const VMetricExporter = new InMemoryMetricExporter(AggregationTemporality.CUMULATIVE)
  const VMeterProvider = new MeterProvider({
    readers: [
      new PeriodicExportingMetricReader({
        exporter: VMetricExporter,
        exportIntervalMillis: 60_000,
      }),
    ],
  })

  beforeEach(async () => {
    await FResetDatabase()
    trace.setGlobalTracerProvider(VTracerProvider)
    metrics.setGlobalMeterProvider(VMeterProvider)
  })
  afterEach(async () => {
    await Promise.all([VTracerProvider.shutdown(), VMeterProvider.shutdown()])
    trace.disable()
    metrics.disable()
  })

  /** Current points of the collab metrics: value and labels by metric name. */
  async function FReadMetrics() {
    VMetricExporter.reset()
    await VMeterProvider.forceFlush()
    const VPoints = VMetricExporter.getMetrics()
      .flatMap((VResource) => VResource.scopeMetrics)
      .flatMap((VScope) => VScope.metrics)
      .filter((VMetric) => VMetric.descriptor.name.startsWith('cowrite.collab.'))
      .map((VMetric) => [
        VMetric.descriptor.name,
        VMetric.dataPoints.map((VPoint) => [VPoint.value, VPoint.attributes]),
      ])
    return Object.fromEntries(VPoints)
  }

  it('records the outcome, counts what is open and never logs the link token', async () => {
    const VLines: string[] = []
    const VApp = FBuildApp({
      logger: { ...VLoggerOptions, stream: { write: (VLine: string) => void VLines.push(VLine) } },
    })
    const VBaseUrl = await FListen(VApp)
    const VAna = await FCreateSignedInUser(VApp, 'ana@example.com')
    const VGuest = await FCreateGuest(VApp)
    const VDocument: TDocumentResponse = (
      await FPostJson(VApp, '/documents', {}, VAna.cookie)
    ).json()
    const VLinksUrl = `/documents/${VDocument.id}/share-links`
    const VLink: TCreatedShareLinkResponse = (
      await FPostJson(VApp, VLinksUrl, { role: 'commenter' }, VAna.cookie)
    ).json()
    const VUrl = `${VBaseUrl}/collab/${VDocument.id}`

    const VAnaClient = await FConnect(VUrl, { cookie: VAna.cookie })
    await FConnect(VUrl, { cookie: VGuest.cookie, linkToken: VLink.token })
    await FRefusedStatus(VUrl, { cookie: VGuest.cookie, linkToken: 'wrong-secret-token' })

    expect(await FReadMetrics()).toEqual({
      'cowrite.collab.open_connections': [[2, {}]],
      'cowrite.collab.active_rooms': [[1, {}]],
    })

    VAnaClient.socket.close(1000)
    await VAnaClient.closed
    await VApp.close()

    expect(await FReadMetrics()).toEqual({
      'cowrite.collab.open_connections': [[0, {}]],
      'cowrite.collab.active_rooms': [[0, {}]],
    })

    const VUpgrades = VSpanExporter.getFinishedSpans()
      .filter((VSpan) => VSpan.name === 'collab.upgrade')
      .map((VSpan) => VSpan.attributes)
    expect(VUpgrades).toMatchObject([
      {
        'cowrite.collab.outcome': 'Accepted',
        'cowrite.document.role': 'owner',
        'cowrite.document.via_link': false,
      },
      {
        'cowrite.collab.outcome': 'Accepted',
        'cowrite.document.role': 'commenter',
        'cowrite.document.via_link': true,
      },
      { 'cowrite.collab.outcome': 'NoRole' },
    ])

    const VLogs = VLines.map((VLine) => JSON.parse(VLine)).filter((VLine) =>
      String(VLine.msg).startsWith('collab'),
    )
    expect(VLogs.map((VLine) => VLine.msg)).toEqual([
      'collab connection opened',
      'collab connection opened',
      'collab connection refused',
      'collab connection closed',
      'collab connection closed',
    ])
    expect(VLogs[2]).toMatchObject({ reason: 'NoRole', path: `/collab/${VDocument.id}` })
    expect(VLogs.slice(3).map((VLine) => VLine.closeCode)).toEqual([1000, 1001])
    expect(JSON.stringify([VLogs, VUpgrades])).not.toMatch(
      new RegExp(`${VLink.token}|wrong-secret-token|example\\.com`),
    )
  })
})
