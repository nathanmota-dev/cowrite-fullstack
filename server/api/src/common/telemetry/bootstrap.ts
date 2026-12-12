import { FStartTelemetry } from './sdk'

// Imported first in `server.ts` so OpenTelemetry context, providers and diagnostics_channel
// subscribers are active before Fastify, Drizzle or Resend handle traffic.
FStartTelemetry()
