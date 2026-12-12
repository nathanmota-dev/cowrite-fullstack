const VKnownAuthRoutes = new Set([
  '/api/auth/sign-up/email',
  '/api/auth/sign-in/email',
  '/api/auth/verify-email',
  '/api/auth/send-verification-email',
  '/api/auth/sign-in/magic-link',
  '/api/auth/magic-link/verify',
  '/api/auth/request-password-reset',
  '/api/auth/reset-password',
  '/api/auth/sign-in/anonymous',
  '/api/auth/get-session',
  '/api/auth/sign-out',
  '/api/auth/open-api/generate-schema',
])

const VResetPasswordTokenPattern = /^(\/api\/auth\/reset-password\/)([^/?#]+)/i

/**
 * Removes sensitive tokens from a URL path or query string:
 * - `?link=` (document share links)
 * - `?token=` (email verification, magic link and password reset callbacks)
 * - `/api/auth/reset-password/<token>` (Better Auth reset link path parameter)
 */
export function FRedactSensitiveUrl(VUrl: string): string {
  return VUrl.replace(/([?&](?:link|token)=)[^&#]*/gi, '$1[redacted]').replace(
    VResetPasswordTokenPattern,
    '$1[redacted]',
  )
}

/**
 * Strips the query string and fragment from a request URL, keeping only the pathname.
 */
export function FExtractPathname(VUrl: string): string {
  const VEnd = VUrl.search(/[?#]/)
  return VEnd === -1 ? VUrl : VUrl.slice(0, VEnd)
}

/**
 * Maps a Better Auth pathname under `/api/auth/*` to a bounded-cardinality route template.
 * Unknown subpaths collapse to `/api/auth/*` so metrics never explode in cardinality.
 */
export function FResolveAuthRoute(VPathname: string): string {
  const VNormalized = VPathname.length > 1 ? VPathname.replace(/\/+$/, '') : VPathname
  if (VKnownAuthRoutes.has(VNormalized)) return VNormalized
  if (VResetPasswordTokenPattern.test(VNormalized)) return '/api/auth/reset-password/:token'
  return '/api/auth/*'
}

/**
 * Resolves the route template recorded on HTTP spans (`http.route`) and metrics.
 * Fastify's wildcard `/api/auth/*` is refined via `FResolveAuthRoute`; unmatched 404 paths
 * collapse to `UNMATCHED` to keep Prometheus cardinality bounded.
 */
export function FResolveRouteTemplate(VRouteUrl: string | undefined, VPathname: string): string {
  if (!VRouteUrl) return 'UNMATCHED'
  if (VRouteUrl === '/api/auth/*') return FResolveAuthRoute(VPathname)
  return VRouteUrl
}

/**
 * Routes excluded from Tempo traces (noisy probes and API docs). They still record HTTP metrics.
 */
export function FShouldIgnoreTrace(VPathname: string): boolean {
  return (
    VPathname === '/health' ||
    VPathname === '/docs' ||
    VPathname.startsWith('/docs/') ||
    VPathname === '/api/auth/open-api/generate-schema'
  )
}
