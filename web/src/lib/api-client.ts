import { type TErrorCode, VErrorResponseSchema } from '@cowrite/contracts'
import type { z } from 'zod'
import { VEnv } from '@/env'

/**
 * An error answer of the API, with the code clients switch on. A body outside the contract
 * (a proxy page, for example) becomes `InternalError`.
 */
export class CApiError extends Error {
  readonly VCode: TErrorCode
  readonly VStatus: number

  constructor(VCode: TErrorCode, VMessage: string, VStatus: number) {
    super(VMessage)
    this.name = 'ApiError'
    this.VCode = VCode
    this.VStatus = VStatus
  }
}

interface IApiRequestOptions<TSchema extends z.ZodType> {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  /** Contract of the success body. A 204 answer resolves to `null` without parsing. */
  schema: TSchema
}

/**
 * Calls one of the API's own routes (not `/api/auth/*`, which go through the Better Auth
 * client), with the session cookie, and parses the answer with its contract.
 */
export async function FApiRequest<TSchema extends z.ZodType>(
  VPath: string,
  { method: VMethod = 'GET', body: VBody, schema: VSchema }: IApiRequestOptions<TSchema>,
): Promise<z.infer<TSchema>> {
  const VResponse = await fetch(`${VEnv.VITE_API_URL}${VPath}`, {
    method: VMethod,
    credentials: 'include',
    headers: VBody === undefined ? undefined : { 'content-type': 'application/json' },
    body: VBody === undefined ? undefined : JSON.stringify(VBody),
  })

  if (!VResponse.ok) {
    const VError = VErrorResponseSchema.safeParse(await VResponse.json().catch(() => null))
    if (VError.success) throw new CApiError(VError.data.code, VError.data.message, VResponse.status)
    throw new CApiError('InternalError', 'Unexpected error answer.', VResponse.status)
  }

  if (VResponse.status === 204) return null as z.infer<TSchema>
  return VSchema.parse(await VResponse.json())
}
