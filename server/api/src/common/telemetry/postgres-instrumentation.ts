import { tracingChannel } from 'node:diagnostics_channel'
import { type Span, SpanKind, SpanStatusCode } from '@opentelemetry/api'
import {
  ATTR_DB_NAMESPACE,
  ATTR_DB_OPERATION_NAME,
  ATTR_DB_QUERY_TEXT,
  ATTR_DB_RESPONSE_STATUS_CODE,
  ATTR_DB_SYSTEM_NAME,
  ATTR_ERROR_TYPE,
  ATTR_SERVER_ADDRESS,
  ATTR_SERVER_PORT,
} from '@opentelemetry/semantic-conventions'
import { FRecordDbQueryDuration } from './metrics'
import { FGetTracer } from './spans'

interface IPostgresQueryContext {
  query?: string | null
  database?: string | null
  host?: string | null
  port?: number | null
  command?: string | null
  count?: number | null
  error?: unknown
}

interface IQuerySpanState {
  span: Span
  startTime: number
  operation: string
  table?: string
  database?: string
  errorType?: string
}

const VTablePatterns: RegExp[] = [
  /\bfrom\s+"?([a-zA-Z_][\w$]*)"?/i,
  /\binto\s+"?([a-zA-Z_][\w$]*)"?/i,
  /\bupdate\s+"?([a-zA-Z_][\w$]*)"?/i,
  /\bdelete\s+from\s+"?([a-zA-Z_][\w$]*)"?/i,
]

function FParseSqlSummary(VSql: string | null | undefined): { operation: string; table?: string } {
  if (!VSql) return { operation: 'QUERY' }
  const VTrimmed = VSql.trim()
  const VOpMatch = VTrimmed.match(/^([a-zA-Z]+)/)
  const VOperation = VOpMatch?.[1]?.toUpperCase() ?? 'QUERY'

  for (const VPattern of VTablePatterns) {
    const VMatch = VTrimmed.match(VPattern)
    if (VMatch?.[1]) return { operation: VOperation, table: VMatch[1] }
  }
  return { operation: VOperation }
}

function FSpanName(VOperation: string, VTable?: string): string {
  return VTable ? `${VOperation} ${VTable}` : VOperation
}

function FExtractSqlState(VError: unknown): string | undefined {
  if (typeof VError !== 'object' || VError === null || !('code' in VError)) return undefined
  const VCode = (VError as { code?: unknown }).code
  return typeof VCode === 'string' && VCode.length > 0 ? VCode : undefined
}

/**
 * Subscribes to `postgres` v4's native `diagnostics_channel` (`postgres:query`).
 * Emits one `CLIENT` span per SQL query with parameterized SQL (`$1, $2` — never parameter values)
 * and records `db.client.operation.duration`. Works with Drizzle, Better Auth and raw `postgres`
 * queries without ESM monkey-patching.
 */
export function FRegisterPostgresInstrumentation(): () => void {
  const VChannel = tracingChannel<object, IPostgresQueryContext>('postgres:query')
  const VStates = new WeakMap<object, IQuerySpanState>()

  const VSubscribers = {
    start(VContext: IPostgresQueryContext) {
      const { operation: VOperation, table: VTable } = FParseSqlSummary(VContext.query)
      const VDatabase = VContext.database ?? undefined
      const VSpan = FGetTracer().startSpan(FSpanName(VOperation, VTable), {
        kind: SpanKind.CLIENT,
        attributes: {
          [ATTR_DB_SYSTEM_NAME]: 'postgresql',
          [ATTR_DB_OPERATION_NAME]: VOperation,
          ...(VDatabase ? { [ATTR_DB_NAMESPACE]: VDatabase } : {}),
          ...(VContext.query ? { [ATTR_DB_QUERY_TEXT]: VContext.query } : {}),
        },
      })

      VStates.set(VContext, {
        span: VSpan,
        startTime: performance.now(),
        operation: VOperation,
        table: VTable,
        database: VDatabase,
      })
    },

    error(VContext: IPostgresQueryContext) {
      const VState = VStates.get(VContext)
      if (!VState) return

      const VError =
        VContext.error instanceof Error
          ? VContext.error
          : new Error(String(VContext.error ?? 'PostgreSQL query failed'))
      const VSqlState = FExtractSqlState(VContext.error)

      VState.errorType = VSqlState ?? VError.name
      VState.span.recordException(VError)
      VState.span.setStatus({ code: SpanStatusCode.ERROR, message: VError.message })
      VState.span.setAttribute(ATTR_ERROR_TYPE, VState.errorType)
      if (VSqlState) VState.span.setAttribute(ATTR_DB_RESPONSE_STATUS_CODE, VSqlState)
    },

    asyncEnd(VContext: IPostgresQueryContext) {
      const VState = VStates.get(VContext)
      if (!VState) return
      VStates.delete(VContext)

      const VOperation = VContext.command?.toUpperCase() || VState.operation
      if (VOperation !== VState.operation) {
        VState.span.setAttribute(ATTR_DB_OPERATION_NAME, VOperation)
        VState.span.updateName(FSpanName(VOperation, VState.table))
      }
      if (VContext.host) VState.span.setAttribute(ATTR_SERVER_ADDRESS, VContext.host)
      if (typeof VContext.port === 'number') {
        VState.span.setAttribute(ATTR_SERVER_PORT, VContext.port)
      }

      VState.span.end()

      FRecordDbQueryDuration({
        durationSeconds: (performance.now() - VState.startTime) / 1000,
        operation: VOperation,
        database: VState.database,
        errorType: VState.errorType,
      })
    },
  }

  VChannel.subscribe(VSubscribers)
  return () => {
    VChannel.unsubscribe(VSubscribers)
  }
}
