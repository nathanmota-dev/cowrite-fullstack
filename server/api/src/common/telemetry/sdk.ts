import { context, logs, metrics, propagation, trace } from '@opentelemetry/api'
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks'
import {
  CompositePropagator,
  W3CBaggagePropagator,
  W3CTraceContextPropagator,
} from '@opentelemetry/core'
import { OTLPLogExporter } from '@opentelemetry/exporter-logs-otlp-proto'
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-proto'
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-proto'
import { registerInstrumentations } from '@opentelemetry/instrumentation'
import { RuntimeNodeInstrumentation } from '@opentelemetry/instrumentation-runtime-node'
import { UndiciInstrumentation } from '@opentelemetry/instrumentation-undici'
import { defaultResource, resourceFromAttributes } from '@opentelemetry/resources'
import { BatchLogRecordProcessor, LoggerProvider } from '@opentelemetry/sdk-logs'
import { MeterProvider, PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics'
import { BatchSpanProcessor, TracerProvider } from '@opentelemetry/sdk-trace'
import {
  ATTR_DEPLOYMENT_ENVIRONMENT_NAME,
  ATTR_SERVICE_NAME,
  ATTR_SERVICE_VERSION,
} from '@opentelemetry/semantic-conventions'
import { VEnv } from '../../config/env'
import { FRegisterPostgresInstrumentation } from './postgres-instrumentation'

const VDefaultDevOtlpEndpoint = 'http://localhost:4318'

interface ITelemetryHandle {
  shutdown: () => Promise<void>
}

let VActiveHandle: ITelemetryHandle | null = null

function FResolveOtlpEndpoint(): string | undefined {
  if (VEnv.NODE_ENV === 'test' || VEnv.OTEL_SDK_DISABLED) return undefined
  if (VEnv.OTEL_EXPORTER_OTLP_ENDPOINT) {
    return VEnv.OTEL_EXPORTER_OTLP_ENDPOINT.replace(/\/+$/, '')
  }
  return VEnv.NODE_ENV === 'development' ? VDefaultDevOtlpEndpoint : undefined
}

/**
 * Starts OpenTelemetry traces, metrics and logs exported via OTLP/HTTP Protobuf to the Collector
 * (`grafana/otel-lgtm` in dev). Disabled in `test` and when `OTEL_SDK_DISABLED=true`.
 * When the Collector is unreachable, exporters drop batches in the background and the API keeps
 * serving requests normally.
 */
export function FStartTelemetry(): boolean {
  if (VActiveHandle) return true

  const VEndpoint = FResolveOtlpEndpoint()
  if (!VEndpoint) return false

  const VResource = defaultResource().merge(
    resourceFromAttributes({
      [ATTR_SERVICE_NAME]: VEnv.OTEL_SERVICE_NAME,
      [ATTR_SERVICE_VERSION]: '0.1.0',
      [ATTR_DEPLOYMENT_ENVIRONMENT_NAME]: VEnv.NODE_ENV,
    }),
  )

  const VContextManager = new AsyncLocalStorageContextManager()
  VContextManager.enable()
  context.setGlobalContextManager(VContextManager)

  propagation.setGlobalPropagator(
    new CompositePropagator({
      propagators: [new W3CTraceContextPropagator(), new W3CBaggagePropagator()],
    }),
  )

  const VTracerProvider = new TracerProvider({
    resource: VResource,
    spanProcessors: [
      new BatchSpanProcessor({
        exporter: new OTLPTraceExporter({ url: `${VEndpoint}/v1/traces` }),
      }),
    ],
  })
  trace.setGlobalTracerProvider(VTracerProvider)

  const VMetricIntervalMs =
    VEnv.OTEL_METRIC_EXPORT_INTERVAL ?? (VEnv.NODE_ENV === 'development' ? 15_000 : 60_000)

  const VMeterProvider = new MeterProvider({
    resource: VResource,
    readers: [
      new PeriodicExportingMetricReader({
        exporter: new OTLPMetricExporter({ url: `${VEndpoint}/v1/metrics` }),
        exportIntervalMillis: VMetricIntervalMs,
      }),
    ],
  })
  metrics.setGlobalMeterProvider(VMeterProvider)

  const VLoggerProvider = new LoggerProvider({
    resource: VResource,
    processors: [
      new BatchLogRecordProcessor({
        exporter: new OTLPLogExporter({ url: `${VEndpoint}/v1/logs` }),
      }),
    ],
  })
  logs.setGlobalLoggerProvider(VLoggerProvider)

  const FDisableInstrumentations = registerInstrumentations({
    tracerProvider: VTracerProvider,
    meterProvider: VMeterProvider,
    loggerProvider: VLoggerProvider,
    instrumentations: [
      new UndiciInstrumentation({
        ignoreRequestHook: (VRequest) => `${VRequest.origin}${VRequest.path}`.startsWith(VEndpoint),
      }),
      new RuntimeNodeInstrumentation(),
    ],
  })

  const FUnsubscribePostgres = FRegisterPostgresInstrumentation()

  VActiveHandle = {
    async shutdown() {
      FUnsubscribePostgres()
      FDisableInstrumentations()
      await Promise.allSettled([
        VTracerProvider.shutdown(),
        VMeterProvider.shutdown(),
        VLoggerProvider.shutdown(),
      ])
      VContextManager.disable()
    },
  }

  return true
}

/**
 * Flushes pending spans, metrics and logs and releases instrumentation hooks.
 */
export async function FShutdownTelemetry(): Promise<void> {
  if (!VActiveHandle) return
  const VHandle = VActiveHandle
  VActiveHandle = null
  await VHandle.shutdown()
}
