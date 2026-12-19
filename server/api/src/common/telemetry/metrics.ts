import {
  type Counter,
  type Histogram,
  type Meter,
  metrics,
  type UpDownCounter,
} from '@opentelemetry/api'
import {
  ATTR_DB_NAMESPACE,
  ATTR_DB_OPERATION_NAME,
  ATTR_DB_SYSTEM_NAME,
  ATTR_ERROR_TYPE,
  ATTR_HTTP_REQUEST_METHOD,
  ATTR_HTTP_RESPONSE_STATUS_CODE,
  ATTR_HTTP_ROUTE,
} from '@opentelemetry/semantic-conventions'

const VMeterName = 'cowrite-api'

// OTel HTTP Server semantic convention bucket boundaries (seconds).
const VHttpDurationBuckets = [
  0.005, 0.01, 0.025, 0.05, 0.075, 0.1, 0.25, 0.5, 0.75, 1, 2.5, 5, 7.5, 10,
]

// OTel Database Client semantic convention bucket boundaries (seconds).
const VDbDurationBuckets = [0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1, 5, 10]

interface ITelemetryInstruments {
  httpRequestDuration: Histogram
  httpActiveRequests: UpDownCounter
  dbQueryDuration: Histogram
  documentsCreated: Counter
  documentsRenamed: Counter
  documentsDeleted: Counter
  updates: Counter
  denied: Counter
  batchDuration: Histogram
  rateLimited: Counter
  rateLimitClosed: Counter
  membersInvited: Counter
  membersRoleUpdated: Counter
  membersRemoved: Counter
  shareLinksCreated: Counter
  shareLinksRevoked: Counter
  authEmailsDispatched: Counter
  usersRoleUpdated: Counter
  usersDeleted: Counter
  userSessionsRevoked: Counter
  collabConnections: UpDownCounter
  collabRooms: UpDownCounter
}

const VInstrumentCache = new WeakMap<Meter, ITelemetryInstruments>()

/**
 * Resolves instruments lazily per active `Meter` instance so unit tests can register an in-memory
 * `MeterProvider` without stale references while keeping zero per-request allocation in runtime.
 * Never pass user, document or share link IDs as metric labels.
 */
function FGetInstruments(): ITelemetryInstruments {
  const VMeter = metrics.getMeter(VMeterName)
  const VCached = VInstrumentCache.get(VMeter)
  if (VCached) return VCached

  const VInstruments: ITelemetryInstruments = {
    httpRequestDuration: VMeter.createHistogram('http.server.request.duration', {
      description: 'Duration of inbound HTTP requests.',
      unit: 's',
      advice: { explicitBucketBoundaries: VHttpDurationBuckets },
    }),
    httpActiveRequests: VMeter.createUpDownCounter('http.server.active_requests', {
      description: 'Number of active inbound HTTP requests.',
      unit: '{request}',
    }),
    dbQueryDuration: VMeter.createHistogram('db.client.operation.duration', {
      description: 'Duration of PostgreSQL client queries.',
      unit: 's',
      advice: { explicitBucketBoundaries: VDbDurationBuckets },
    }),
    documentsCreated: VMeter.createCounter('cowrite.documents.created', {
      description: 'Number of documents created.',
    }),
    documentsRenamed: VMeter.createCounter('cowrite.documents.renamed', {
      description: 'Number of documents renamed.',
    }),
    documentsDeleted: VMeter.createCounter('cowrite.documents.deleted', {
      description: 'Number of documents deleted.',
    }),
    updates: VMeter.createCounter('cowrite.collab.updates_received'),
    denied: VMeter.createCounter('cowrite.collab.updates_denied'),
    batchDuration: VMeter.createHistogram('cowrite.collab.batch_duration', { unit: 's' }),
    rateLimited: VMeter.createCounter('cowrite.collab.rate_limited', {
      description: 'Collaboration messages dropped by the per-connection rate limit.',
    }),
    rateLimitClosed: VMeter.createCounter('cowrite.collab.rate_limit_closed', {
      description: 'Collaboration connections closed with 4429 for staying over the limit.',
    }),
    membersInvited: VMeter.createCounter('cowrite.sharing.members_invited', {
      description: 'Number of document member invitations.',
    }),
    membersRoleUpdated: VMeter.createCounter('cowrite.sharing.members_role_updated', {
      description: 'Number of document member role updates.',
    }),
    membersRemoved: VMeter.createCounter('cowrite.sharing.members_removed', {
      description: 'Number of document member removals.',
    }),
    shareLinksCreated: VMeter.createCounter('cowrite.sharing.links_created', {
      description: 'Number of share links created.',
    }),
    shareLinksRevoked: VMeter.createCounter('cowrite.sharing.links_revoked', {
      description: 'Number of share links revoked.',
    }),
    authEmailsDispatched: VMeter.createCounter('cowrite.auth.emails_dispatched', {
      description: 'Number of authentication emails dispatched.',
    }),
    usersRoleUpdated: VMeter.createCounter('cowrite.users.role_updated', {
      description: 'Number of global role changes made by an admin.',
    }),
    usersDeleted: VMeter.createCounter('cowrite.users.deleted', {
      description: 'Number of users deleted by an admin.',
    }),
    userSessionsRevoked: VMeter.createCounter('cowrite.users.sessions_revoked', {
      description: 'Number of session revocations made by an admin.',
    }),
    collabConnections: VMeter.createUpDownCounter('cowrite.collab.open_connections', {
      description: 'Number of open collaboration WebSocket connections.',
    }),
    collabRooms: VMeter.createUpDownCounter('cowrite.collab.active_rooms', {
      description: 'Number of documents with at least one open connection in this instance.',
    }),
  }

  VInstrumentCache.set(VMeter, VInstruments)
  return VInstruments
}

export function FRecordHttpRequestDuration(VInput: {
  durationSeconds: number
  method: string
  route: string
  statusCode: number
}): void {
  FGetInstruments().httpRequestDuration.record(VInput.durationSeconds, {
    [ATTR_HTTP_REQUEST_METHOD]: VInput.method,
    [ATTR_HTTP_ROUTE]: VInput.route,
    [ATTR_HTTP_RESPONSE_STATUS_CODE]: VInput.statusCode,
  })
}

export function FAdjustActiveRequests(VDelta: 1 | -1, VMethod: string): void {
  FGetInstruments().httpActiveRequests.add(VDelta, {
    [ATTR_HTTP_REQUEST_METHOD]: VMethod,
  })
}

export function FRecordDbQueryDuration(VInput: {
  durationSeconds: number
  operation: string
  database?: string
  errorType?: string
}): void {
  FGetInstruments().dbQueryDuration.record(VInput.durationSeconds, {
    [ATTR_DB_SYSTEM_NAME]: 'postgresql',
    [ATTR_DB_OPERATION_NAME]: VInput.operation,
    ...(VInput.database ? { [ATTR_DB_NAMESPACE]: VInput.database } : {}),
    ...(VInput.errorType ? { [ATTR_ERROR_TYPE]: VInput.errorType } : {}),
  })
}

export function FIncrementDocumentMetric(VEvent: 'created' | 'renamed' | 'deleted'): void {
  const VInstruments = FGetInstruments()
  if (VEvent === 'created') VInstruments.documentsCreated.add(1)
  else if (VEvent === 'renamed') VInstruments.documentsRenamed.add(1)
  else if (VEvent === 'deleted') VInstruments.documentsDeleted.add(1)
}

export function FIncrementMemberInvited(VRole: string): void {
  FGetInstruments().membersInvited.add(1, { role: VRole })
}

export function FIncrementMemberRoleUpdated(VRole: string): void {
  FGetInstruments().membersRoleUpdated.add(1, { role: VRole })
}

export function FIncrementMemberRemoved(VRemovalType: 'owner' | 'self'): void {
  // biome-ignore lint/style/useNamingConvention: Prometheus/OTel snake_case metric label
  FGetInstruments().membersRemoved.add(1, { removal_type: VRemovalType })
}

export function FIncrementShareLinkCreated(VRole: string): void {
  FGetInstruments().shareLinksCreated.add(1, { role: VRole })
}

export function FIncrementShareLinkRevoked(): void {
  FGetInstruments().shareLinksRevoked.add(1)
}

export function FIncrementAuthEmailDispatched(
  VTemplate: 'verify_email' | 'magic_link' | 'reset_password' | 'unknown',
  VOutcome: 'sent' | 'logged' | 'failed',
): void {
  FGetInstruments().authEmailsDispatched.add(1, { template: VTemplate, outcome: VOutcome })
}

export function FIncrementUserRoleUpdated(VRole: string): void {
  FGetInstruments().usersRoleUpdated.add(1, { role: VRole })
}

export function FIncrementUserDeleted(): void {
  FGetInstruments().usersDeleted.add(1)
}

/** Counts requests, not sessions: revoking every session of a user adds one with scope `all`. */
export function FIncrementUserSessionsRevoked(VScope: 'one' | 'all'): void {
  FGetInstruments().userSessionsRevoked.add(1, { scope: VScope })
}

export function FAdjustCollabConnections(VDelta: 1 | -1): void {
  FGetInstruments().collabConnections.add(VDelta)
}

export function FAdjustCollabRooms(VDelta: 1 | -1): void {
  FGetInstruments().collabRooms.add(VDelta)
}

export function FCountUpdate(VAllowed: boolean) {
  const VMetrics = FGetInstruments()
  VMetrics.updates.add(1)
  if (!VAllowed) VMetrics.denied.add(1)
}

export function FRecordBatch(VSeconds: number) {
  FGetInstruments().batchDuration.record(VSeconds)
}

/** A message over the connection's limit, by kind: `sync` or `awareness`. */
export function FCountRateLimited(VKind: 'sync' | 'awareness') {
  FGetInstruments().rateLimited.add(1, { kind: VKind })
}

export function FCountRateLimitClosed() {
  FGetInstruments().rateLimitClosed.add(1)
}
