import { anonymousClient, inferAdditionalFields, magicLinkClient } from 'better-auth/client/plugins'
import { createAuthClient } from 'better-auth/react'
import { VEnv } from '@/env'

/**
 * Better Auth client for the API's `/api/auth/*` routes. The session cookie goes with every
 * request (the API allows credentials from the web origin).
 */
export const VAuthClient = createAuthClient({
  baseURL: VEnv.VITE_API_URL,
  basePath: '/api/auth',
  plugins: [
    magicLinkClient(),
    anonymousClient(),
    // Types only: the global role the API adds to the user.
    inferAdditionalFields({ user: { role: { type: 'string', required: false, input: false } } }),
  ],
})
