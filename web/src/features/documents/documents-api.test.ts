import { afterEach, expect, it, vi } from 'vitest'
import {
  FCreateDocument,
  FDeleteDocument,
  FGetDocument,
  FListDocuments,
  FRenameDocument,
} from './documents-api'

const VBase = 'http://localhost:3333/documents'
const VDoc = {
  id: '6f1c2b8e-2d47-4a59-9a77-0d6f6f7a9b10',
  ownerId: '0b8f8e8a-3c4d-4e5f-8a9b-1c2d3e4f5a6b',
  ownerName: 'Ana',
  role: 'owner',
  title: 'Plano',
  createdAt: '2026-12-11T10:00:00.000Z',
  updatedAt: '2026-12-11T10:00:00.000Z',
}
afterEach(() => vi.unstubAllGlobals())

it('encodes link tokens for reading and renaming without sending content', async () => {
  const VFetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json(VDoc))
    .mockResolvedValueOnce(Response.json({ ...VDoc, title: 'Novo' }))
  vi.stubGlobal('fetch', VFetch)
  const VUrl = `${VBase}/${VDoc.id}?link=a%2Bb%26c`
  expect(await FGetDocument(VDoc.id, 'a+b&c')).toEqual(VDoc)
  expect(VFetch).toHaveBeenNthCalledWith(
    1,
    VUrl,
    expect.objectContaining({ method: 'GET', credentials: 'include' }),
  )
  expect((await FRenameDocument(VDoc.id, { title: 'Novo' }, 'a+b&c')).title).toBe('Novo')
  expect(VFetch).toHaveBeenNthCalledWith(
    2,
    VUrl,
    expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ title: 'Novo' }) }),
  )
})

it('creates, lists and deletes owned documents using the collection and document routes', async () => {
  const VPage = { items: [VDoc], page: 1, pageSize: 10, total: 1 }
  const VFetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json(VDoc))
    .mockResolvedValueOnce(Response.json(VPage))
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
  vi.stubGlobal('fetch', VFetch)
  expect(await FCreateDocument({ title: VDoc.title })).toEqual(VDoc)
  expect(VFetch).toHaveBeenNthCalledWith(
    1,
    VBase,
    expect.objectContaining({ method: 'POST', body: JSON.stringify({ title: VDoc.title }) }),
  )
  expect(await FListDocuments({ scope: 'owned', page: 1, pageSize: 10 })).toEqual(VPage)
  expect(VFetch).toHaveBeenNthCalledWith(
    2,
    `${VBase}?scope=owned&page=1&pageSize=10`,
    expect.objectContaining({ method: 'GET' }),
  )
  expect(await FDeleteDocument(VDoc.id)).toBeNull()
  expect(VFetch).toHaveBeenNthCalledWith(
    3,
    `${VBase}/${VDoc.id}`,
    expect.objectContaining({ method: 'DELETE' }),
  )
})
