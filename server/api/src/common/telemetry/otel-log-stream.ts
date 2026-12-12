import { type AnyValue, context, logs, SeverityNumber } from '@opentelemetry/api'
import {
  ATTR_ERROR_TYPE,
  ATTR_HTTP_REQUEST_METHOD,
  ATTR_HTTP_RESPONSE_STATUS_CODE,
  ATTR_HTTP_ROUTE,
  ATTR_NETWORK_PEER_ADDRESS,
  ATTR_SERVER_ADDRESS,
  ATTR_URL_FULL,
} from '@opentelemetry/semantic-conventions'

const VLoggerScope = 'cowrite-api'

const VReservedKeys = new Set([
  'level',
  'time',
  'pid',
  'hostname',
  'msg',
  'trace_id',
  'span_id',
  'trace_flags',
  'req',
  'res',
  'err',
  'responseTime',
])

export interface ILogWriteTarget {
  write(VChunk: string): void
}

function FMapPinoSeverity(VLevel: unknown): {
  severityNumber: SeverityNumber
  severityText: string
} {
  const VNum = typeof VLevel === 'number' ? VLevel : 30
  if (VNum <= 10) return { severityNumber: SeverityNumber.TRACE, severityText: 'TRACE' }
  if (VNum <= 20) return { severityNumber: SeverityNumber.DEBUG, severityText: 'DEBUG' }
  if (VNum <= 30) return { severityNumber: SeverityNumber.INFO, severityText: 'INFO' }
  if (VNum <= 40) return { severityNumber: SeverityNumber.WARN, severityText: 'WARN' }
  if (VNum <= 50) return { severityNumber: SeverityNumber.ERROR, severityText: 'ERROR' }
  return { severityNumber: SeverityNumber.FATAL, severityText: 'FATAL' }
}

function FIsRecord(VValue: unknown): VValue is Record<string, unknown> {
  return typeof VValue === 'object' && VValue !== null && !Array.isArray(VValue)
}

function FSetIfDefined(VAttributes: Record<string, AnyValue>, VKey: string, VValue: unknown): void {
  if (typeof VValue === 'string' || typeof VValue === 'number' || typeof VValue === 'boolean') {
    VAttributes[VKey] = VValue
  }
}

function FExtractAttributes(VRecord: Record<string, unknown>): Record<string, AnyValue> {
  const VAttributes: Record<string, AnyValue> = {}

  if (FIsRecord(VRecord.req)) {
    FSetIfDefined(VAttributes, ATTR_HTTP_REQUEST_METHOD, VRecord.req.method)
    FSetIfDefined(VAttributes, ATTR_URL_FULL, VRecord.req.url)
    FSetIfDefined(VAttributes, ATTR_HTTP_ROUTE, VRecord.req.route)
    FSetIfDefined(VAttributes, ATTR_SERVER_ADDRESS, VRecord.req.host)
    FSetIfDefined(VAttributes, ATTR_NETWORK_PEER_ADDRESS, VRecord.req.remoteAddress)
  }

  if (FIsRecord(VRecord.res)) {
    FSetIfDefined(VAttributes, ATTR_HTTP_RESPONSE_STATUS_CODE, VRecord.res.statusCode)
  }

  if (typeof VRecord.responseTime === 'number') {
    VAttributes['http.response.duration_ms'] = Math.round(VRecord.responseTime * 100) / 100
  }

  if (FIsRecord(VRecord.err)) {
    FSetIfDefined(VAttributes, ATTR_ERROR_TYPE, VRecord.err.type ?? VRecord.err.name)
    FSetIfDefined(VAttributes, 'error.message', VRecord.err.message)
    FSetIfDefined(VAttributes, 'error.stack', VRecord.err.stack)
  }

  for (const [VKey, VValue] of Object.entries(VRecord)) {
    if (VReservedKeys.has(VKey) || VValue === undefined || VValue === null) continue
    if (typeof VValue === 'string' || typeof VValue === 'number' || typeof VValue === 'boolean') {
      VAttributes[VKey] = VValue
    } else if (Array.isArray(VValue) && VValue.every((VItem) => typeof VItem === 'string')) {
      VAttributes[VKey] = VValue
    } else {
      VAttributes[VKey] = JSON.stringify(VValue)
    }
  }

  return VAttributes
}

function FEmitOtelLogRecord(VChunk: string): void {
  const VTrimmed = VChunk.trim()
  if (!VTrimmed) return

  const VParsed: unknown = JSON.parse(VTrimmed)
  if (!FIsRecord(VParsed)) return

  const { severityNumber: VSeverityNumber, severityText: VSeverityText } = FMapPinoSeverity(
    VParsed.level,
  )
  const VTimestamp = typeof VParsed.time === 'number' ? VParsed.time : Date.now()
  const VBody = typeof VParsed.msg === 'string' ? VParsed.msg : ''

  // Runs synchronously inside Pino's write call, so `context.active()` carries the request's
  // trace_id and span_id natively into OTLP -> Loki structured metadata.
  logs.getLogger(VLoggerScope).emit({
    timestamp: VTimestamp,
    severityNumber: VSeverityNumber,
    severityText: VSeverityText,
    body: VBody,
    attributes: FExtractAttributes(VParsed),
    context: context.active(),
  })
}

/**
 * Synchronous Pino destination that keeps writing JSON lines to `VTarget` (default `stdout`)
 * while forwarding every structured log to the global OpenTelemetry `LoggerProvider`.
 */
export function FCreateOtelLogStream(VTarget: ILogWriteTarget = process.stdout): ILogWriteTarget {
  return {
    write(VChunk: string) {
      VTarget.write(VChunk)
      try {
        FEmitOtelLogRecord(VChunk)
      } catch {
        // Telemetry export must never disrupt application logging.
      }
    },
  }
}
