import {
  FPaginatedResponseSchema,
  type TDocumentResponse,
  type TErrorResponse,
  VDocumentResponseSchema,
} from '@cowrite/contracts'
import { eq } from 'drizzle-orm'
import type { InjectOptions, LightMyRequestResponse } from 'fastify'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { FBuildApp } from '../../app'
import { VDb } from '../../db'
import { VDocuments } from '../../db/schema'
import { FCreateSignedInUser } from '../../test/auth-helpers'
import { FResetDatabase } from '../../test/database'

vi.mock('../../lib/email/send-email', () => ({ FSendEmail: vi.fn(async () => {}) }))

const VMissingId = '00000000-0000-4000-8000-000000000000'
const VPageSchema = FPaginatedResponseSchema(VDocumentResponseSchema)

describe('documents routes', () => {
  const VApp = FBuildApp({ logger: false })
  let VAna: { cookie: string; userId: string }
  let VBia: { cookie: string; userId: string }

  beforeAll(() => VApp.ready())
  afterAll(() => VApp.close())
  beforeEach(async () => {
    await FResetDatabase()
    VAna = await FCreateSignedInUser(VApp, 'ana@example.com')
    VBia = await FCreateSignedInUser(VApp, 'bia@example.com')
  })

  function FRequest(VOptions: InjectOptions, VCookie?: string) {
    return VApp.inject({ ...VOptions, headers: VCookie ? { cookie: VCookie } : {} })
  }

  async function FCreate(VCookie: string, VTitle?: string): Promise<TDocumentResponse> {
    const VResponse = await FRequest(
      { method: 'POST', url: '/documents', payload: VTitle === undefined ? {} : { title: VTitle } },
      VCookie,
    )
    expect(VResponse.statusCode).toBe(201)
    return VResponse.json()
  }

  function FErrorCode(VResponse: LightMyRequestResponse) {
    return VResponse.json<TErrorResponse>().code
  }

  describe('POST /documents', () => {
    it('creates a document owned by the user', async () => {
      const VResponse = await FRequest(
        { method: 'POST', url: '/documents', payload: { title: '  Plano  ' } },
        VAna.cookie,
      )

      expect(VResponse.statusCode).toBe(201)
      const VBody = VResponse.json()
      expect(VDocumentResponseSchema.safeParse(VBody).success).toBe(true)
      expect(VBody).toMatchObject({ title: 'Plano', ownerId: VAna.userId, role: 'owner' })
    })

    it('stores an empty title when none is sent', async () => {
      expect((await FCreate(VAna.cookie)).title).toBe('')
    })

    it('answers 400 for a title over 200 characters', async () => {
      const VResponse = await FRequest(
        { method: 'POST', url: '/documents', payload: { title: 'a'.repeat(201) } },
        VAna.cookie,
      )

      expect(VResponse.statusCode).toBe(400)
      expect(FErrorCode(VResponse)).toBe('InvalidParameters')
    })

    it('answers 401 without a session', async () => {
      const VResponse = await FRequest({ method: 'POST', url: '/documents', payload: {} })

      expect(VResponse.statusCode).toBe(401)
      expect(FErrorCode(VResponse)).toBe('Unauthorized')
    })
  })

  describe('GET /documents', () => {
    it('lists only my documents, most recently changed first', async () => {
      const VFirst = await FCreate(VAna.cookie, 'Primeiro')
      await FCreate(VAna.cookie, 'Segundo')
      await FCreate(VBia.cookie, 'Da Bia')
      await FRequest(
        {
          method: 'PATCH',
          url: `/documents/${VFirst.id}`,
          payload: { title: 'Primeiro editado' },
        },
        VAna.cookie,
      )

      const VResponse = await FRequest({ method: 'GET', url: '/documents' }, VAna.cookie)

      expect(VResponse.statusCode).toBe(200)
      const VBody = VResponse.json()
      expect(VPageSchema.safeParse(VBody).success).toBe(true)
      expect(VBody).toMatchObject({ page: 1, pageSize: 20, total: 2 })
      expect(VBody.items.map((VItem: TDocumentResponse) => VItem.title)).toEqual([
        'Primeiro editado',
        'Segundo',
      ])
    })

    it('paginates', async () => {
      for (const VTitle of ['a', 'b', 'c']) await FCreate(VAna.cookie, VTitle)

      const VResponse = await FRequest(
        { method: 'GET', url: '/documents?page=2&pageSize=2' },
        VAna.cookie,
      )

      expect(VResponse.json()).toMatchObject({ page: 2, pageSize: 2, total: 3 })
      expect(VResponse.json().items).toHaveLength(1)
      expect(VResponse.json().items[0].title).toBe('a')
    })

    it('answers 400 for a page size over 100', async () => {
      const VResponse = await FRequest(
        { method: 'GET', url: '/documents?pageSize=101' },
        VAna.cookie,
      )

      expect(VResponse.statusCode).toBe(400)
    })

    it('answers 401 without a session', async () => {
      expect((await FRequest({ method: 'GET', url: '/documents' })).statusCode).toBe(401)
    })
  })

  describe('GET /documents/:documentId', () => {
    it('returns the document to its owner', async () => {
      const VDocument = await FCreate(VAna.cookie, 'Plano')

      const VResponse = await FRequest(
        { method: 'GET', url: `/documents/${VDocument.id}` },
        VAna.cookie,
      )

      expect(VResponse.statusCode).toBe(200)
      expect(VResponse.json()).toEqual(VDocument)
    })

    it('answers 404 to another user, hiding that the document exists', async () => {
      const VDocument = await FCreate(VAna.cookie)

      const VResponse = await FRequest(
        { method: 'GET', url: `/documents/${VDocument.id}` },
        VBia.cookie,
      )

      expect(VResponse.statusCode).toBe(404)
      expect(FErrorCode(VResponse)).toBe('DocumentNotFound')
    })

    it('answers 404 for a missing document and 400 for an invalid id', async () => {
      const VMissing = await FRequest(
        { method: 'GET', url: `/documents/${VMissingId}` },
        VAna.cookie,
      )
      const VInvalid = await FRequest({ method: 'GET', url: '/documents/not-a-uuid' }, VAna.cookie)

      expect(VMissing.statusCode).toBe(404)
      expect(VInvalid.statusCode).toBe(400)
    })

    it('answers 401 without a session', async () => {
      const VDocument = await FCreate(VAna.cookie)

      expect(
        (await FRequest({ method: 'GET', url: `/documents/${VDocument.id}` })).statusCode,
      ).toBe(401)
    })
  })

  describe('PATCH /documents/:documentId', () => {
    it('renames the document and moves updatedAt forward', async () => {
      const VDocument = await FCreate(VAna.cookie, 'Antigo')

      const VResponse = await FRequest(
        { method: 'PATCH', url: `/documents/${VDocument.id}`, payload: { title: 'Novo' } },
        VAna.cookie,
      )

      expect(VResponse.statusCode).toBe(200)
      expect(VResponse.json()).toMatchObject({ id: VDocument.id, title: 'Novo', role: 'owner' })
      expect(Date.parse(VResponse.json().updatedAt)).toBeGreaterThan(
        Date.parse(VDocument.updatedAt),
      )
    })

    it('answers 404 to another user and leaves the title as it was', async () => {
      const VDocument = await FCreate(VAna.cookie, 'Antigo')

      const VResponse = await FRequest(
        { method: 'PATCH', url: `/documents/${VDocument.id}`, payload: { title: 'Invadido' } },
        VBia.cookie,
      )

      expect(VResponse.statusCode).toBe(404)
      const [VRow] = await VDb.select().from(VDocuments).where(eq(VDocuments.id, VDocument.id))
      expect(VRow?.title).toBe('Antigo')
    })

    it('answers 400 for an invalid body', async () => {
      const VDocument = await FCreate(VAna.cookie)

      const VResponse = await FRequest(
        { method: 'PATCH', url: `/documents/${VDocument.id}`, payload: {} },
        VAna.cookie,
      )

      expect(VResponse.statusCode).toBe(400)
      expect(FErrorCode(VResponse)).toBe('InvalidParameters')
    })
  })

  describe('DELETE /documents/:documentId', () => {
    it('deletes the document for good', async () => {
      const VDocument = await FCreate(VAna.cookie)

      const VResponse = await FRequest(
        { method: 'DELETE', url: `/documents/${VDocument.id}` },
        VAna.cookie,
      )

      expect(VResponse.statusCode).toBe(204)
      expect(VResponse.body).toBe('')
      const VAfter = await FRequest(
        { method: 'GET', url: `/documents/${VDocument.id}` },
        VAna.cookie,
      )
      expect(VAfter.statusCode).toBe(404)
    })

    it('answers 404 to another user and keeps the document', async () => {
      const VDocument = await FCreate(VAna.cookie)

      const VResponse = await FRequest(
        { method: 'DELETE', url: `/documents/${VDocument.id}` },
        VBia.cookie,
      )

      expect(VResponse.statusCode).toBe(404)
      const VRows = await VDb.select().from(VDocuments).where(eq(VDocuments.id, VDocument.id))
      expect(VRows).toHaveLength(1)
    })
  })
})
