import { QueryClient } from '@tanstack/react-query'
import { CApiError } from './api-client'

/**
 * Retries once only when the API could not be reached. An answer from the API, even a 500, is
 * shown right away: retrying it would only keep the person looking at a skeleton.
 */
export function FCreateQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: (VFailureCount, VError) => !(VError instanceof CApiError) && VFailureCount < 1,
      },
    },
  })
}
