import {
  type TDocumentContent,
  type TDocumentResponse,
  type TErrorResponse,
  type TShareRole,
  VDocumentContentResponseSchema,
} from '@cowrite/contracts'
import { eq } from 'drizzle-orm'
import type { InjectOptions, LightMyRequestResponse } from 'fastify'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { FBuildApp } from '../../app'
import { VDb } from '../../db'
import { VDocumentContents } from '../../db/schema'
import { FCreateGuest, FCreateSignedInUser } from '../../test/auth-helpers'
import { FResetDatabase } from '../../test/database'

vi.mock('../../lib/email/send-email', () => ({ FSendEmail: vi.fn(async () => {}) }))
vi.mock('../../documents/permission-events', () => ({
  FNotifyPermissionChanged: vi.fn(async () => {}),
}))

const VMissingId = '00000000-0000-4000-8000-000000000000'

const VContent: TDocumentContent = {
  type: 'doc',
  content: [
    { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Plano' }] },
    { type: 'paragraph', content: [{ type: 'text', text: 'Primeira linha' }] },
  ],
}

describe('document content routes', () => {
  const VApp = FBuildApp({ logger: false })
  let VAna: { cookie: string; userId: string }
  let VBia: { cookie: string; userId: string }
  let VDocument: TDocumentResponse
  let VContentUrl: string

  beforeAll(() => VApp.ready())
  afterAll(() => VApp.close())
  beforeEach(async () => {
    await FResetDatabase()
    VAna = await FCreateSignedInUser(VApp, 'ana@example.com')
    VBia = await FCreateSignedInUser(VApp, 'bia@example.com')
    VDocument = (await FRequest(VAna, { method: 'POST', url: '/documents', payload: {} })).json()
    VContentUrl = `/documents/${VDocument.id}/content`
  })

  function FRequest(VPerson: { cookie: string } | null, VOptions: InjectOptions) {
    return VApp.inject({ ...VOptions, headers: VPerson ? { cookie: VPerson.cookie } : {} })
  }

  function FSave(
    VPerson: { cookie: string },
    VPayload: unknown = { content: VContent },
    VUrl = VContentUrl,
  ) {
    return FRequest(VPerson, { method: 'PUT', url: VUrl, payload: VPayload as object })
  }

  function FInvite(VEmail: string, VRole: TShareRole) {
    return FRequest(VAna, {
      method: 'POST',
      url: `/documents/${VDocument.id}/members`,
      payload: { email: VEmail, role: VRole },
    })
  }

  async function FLinkToken(VRole: TShareRole): Promise<string> {
    const VResponse = await FRequest(VAna, {
      method: 'POST',
      url: `/documents/${VDocument.id}/share-links`,
      payload: { role: VRole },
    })
    return VResponse.json<{ token: string }>().token
  }

  function FExpectError(VResponse: LightMyRequestResponse, VStatus: number, VCode: string) {
    expect(VResponse.statusCode).toBe(VStatus)
    expect(VResponse.json<TErrorResponse>().code).toBe(VCode)
  }

  it('answers null content for a document never saved', async () => {
    const VResponse = await FRequest(VAna, { method: 'GET', url: VContentUrl })
    expect(VResponse.statusCode).toBe(200)
    expect(VResponse.json()).toEqual({ content: null, updatedAt: null })
  })

  it('saves the content, replaces it on the next save and reads it back', async () => {
    const VFirst = await FSave(VAna)
    expect(VFirst.statusCode).toBe(200)
    expect(VDocumentContentResponseSchema.safeParse(VFirst.json()).success).toBe(true)
    expect(VFirst.json().content).toEqual(VContent)

    const VSecond: TDocumentContent = { type: 'doc', content: [{ type: 'paragraph' }] }
    expect((await FSave(VAna, { content: VSecond })).statusCode).toBe(200)

    const VRead = await FRequest(VAna, { method: 'GET', url: VContentUrl })
    expect(VRead.json().content).toEqual(VSecond)
    expect(await VDb.select().from(VDocumentContents)).toHaveLength(1)
  })

  it('bumps the document updatedAt on save', async () => {
    const VSaved = (await FSave(VAna)).json<{ updatedAt: string }>()
    const VAfter = await FRequest(VAna, { method: 'GET', url: `/documents/${VDocument.id}` })
    expect(VAfter.json<TDocumentResponse>().updatedAt).toBe(VSaved.updatedAt)
    expect(new Date(VSaved.updatedAt).getTime()).toBeGreaterThan(
      new Date(VDocument.updatedAt).getTime(),
    )
  })

  it('lets an invited editor save and keeps commenters and viewers read-only', async () => {
    await FInvite('bia@example.com', 'editor')
    expect((await FSave(VBia)).statusCode).toBe(200)

    for (const VRole of ['commenter', 'viewer'] as const) {
      await FInvite('bia@example.com', VRole)
      FExpectError(await FSave(VBia), 403, 'Forbidden')
      const VRead = await FRequest(VBia, { method: 'GET', url: VContentUrl })
      expect(VRead.statusCode).toBe(200)
      expect(VRead.json().content).toEqual(VContent)
    }
  })

  it('hides the document from people without a role', async () => {
    FExpectError(await FRequest(VBia, { method: 'GET', url: VContentUrl }), 404, 'DocumentNotFound')
    FExpectError(await FSave(VBia), 404, 'DocumentNotFound')
    FExpectError(
      await FSave(VAna, { content: VContent }, `/documents/${VMissingId}/content`),
      404,
      'DocumentNotFound',
    )
  })

  it('asks for a session', async () => {
    FExpectError(await FRequest(null, { method: 'GET', url: VContentUrl }), 401, 'Unauthorized')
  })

  it('lets a guest save with an editor link and only read with a viewer link', async () => {
    const VGuest = await FCreateGuest(VApp)
    const VEditorUrl = `${VContentUrl}?link=${await FLinkToken('editor')}`
    expect((await FSave(VGuest, { content: VContent }, VEditorUrl)).statusCode).toBe(200)

    const VViewerUrl = `${VContentUrl}?link=${await FLinkToken('viewer')}`
    FExpectError(await FSave(VGuest, { content: VContent }, VViewerUrl), 403, 'Forbidden')
    const VRead = await FRequest(VGuest, { method: 'GET', url: VViewerUrl })
    expect(VRead.json().content).toEqual(VContent)
  })

  it('refuses a body that is not editor content', async () => {
    for (const VPayload of [{}, { content: { type: 'paragraph' } }, { content: 'texto' }]) {
      FExpectError(await FSave(VAna, VPayload), 400, 'InvalidParameters')
    }
  })

  it('deletes the content with the document', async () => {
    await FSave(VAna)
    await FRequest(VAna, { method: 'DELETE', url: `/documents/${VDocument.id}` })
    const VRows = await VDb.select()
      .from(VDocumentContents)
      .where(eq(VDocumentContents.documentId, VDocument.id))
    expect(VRows).toHaveLength(0)
  })
})
