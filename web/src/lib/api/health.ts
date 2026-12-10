import { type THealthResponse, VHealthResponseSchema } from '@cowrite/contracts'
import { VEnv } from '@/env'

/**
 * Fetches `GET /health` and validates the body against the contract.
 */
export async function FFetchHealth(VFetch: typeof fetch = fetch): Promise<THealthResponse> {
  const VResponse = await VFetch(`${VEnv.VITE_API_URL}/health`)
  if (!VResponse.ok) {
    throw new Error(`Health check failed with status ${VResponse.status}`)
  }
  return VHealthResponseSchema.parse(await VResponse.json())
}
