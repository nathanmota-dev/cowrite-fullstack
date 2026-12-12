import { VDocumentResponseSchema } from '@cowrite/contracts'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { CApiError, FApiRequest } from './api-client'

const VDocument = {
  id: '6f1c2b8e-2d47-4a59-9a77-0d6f6f7a9b10',
  title: 'Plano',
  ownerId: '0b8f8e8a-3c4d-4e5f-8a9b-1c2d3e4f5a6b',
  ownerName: 'Ana',
  role: 'owner',
  createdAt: '2026-12-11T10:00:00.000Z',
  updatedAt: '2026-12-11T10:00:00.000Z',
}

function FStubFetch(VStatus: number, VBody?: unknown) {
  const FFetch = vi.fn(
    async () =>
      new Response(VBody === undefined ? null : JSON.stringify(VBody), {
        status: VStatus,
        headers: { 'content-type': 'application/json' },
      }),
  )
  vi.stubGlobal('fetch', FFetch)
  return FFetch
}

describe('FApiRequest', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('sends the cookie and the JSON body, and parses the answer with the contract', async () => {
    const FFetch = FStubFetch(201, VDocument)

    const VResult = await FApiRequest('/documents', {
      method: 'POST',
      body: { title: 'Plano' },
      schema: VDocumentResponseSchema,
    })

    expect(VResult).toEqual(VDocument)
    expect(FFetch).toHaveBeenCalledWith(
      'http://localhost:3333/documents',
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
        body: JSON.stringify({ title: 'Plano' }),
      }),
    )
  })

  it('resolves a 204 to null', async () => {
    FStubFetch(204)

    expect(await FApiRequest('/documents/1', { method: 'DELETE', schema: z.null() })).toBeNull()
  })

  it('throws a CApiError with the code of the error body', async () => {
    FStubFetch(404, { code: 'DocumentNotFound', message: 'Document not found.' })

    const VError = await FApiRequest('/documents/1', { schema: VDocumentResponseSchema }).catch(
      (VCaught: unknown) => VCaught,
    )

    expect(VError).toBeInstanceOf(CApiError)
    expect(VError).toMatchObject({ VCode: 'DocumentNotFound', VStatus: 404 })
  })

  it('turns an error answer outside the contract into InternalError', async () => {
    FStubFetch(502, { unexpected: true })

    await expect(
      FApiRequest('/documents', { schema: VDocumentResponseSchema }),
    ).rejects.toMatchObject({ VCode: 'InternalError', VStatus: 502 })
  })
})
