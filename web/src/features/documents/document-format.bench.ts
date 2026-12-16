import { describe, expect, test } from 'vitest'
import * as VUserFormat from '../users/user-format'
import * as VDocumentFormat from './document-format'

// Bind the exports once so the measured loops do not pay the module runner's getters.
const { FDeviceName, FFormatDate } = VUserFormat
const { FDocumentTitle, FRelativeTime } = VDocumentFormat

// Fixed inputs and run options keep every run comparable across commits and runners.
const VRunOptions = { time: 1_000, warmupTime: 300, warmupIterations: 10 }
const VNow = Date.parse('2026-12-15T12:00:00.000Z')

// One page of the document list: titles (some empty) and update times from seconds to years ago.
const VDocuments = Array.from({ length: 100 }, (_, VIndex) => ({
  title: VIndex % 10 === 0 ? '   ' : `Documento ${VIndex}`,
  updatedAt: new Date(VNow - VIndex ** 4 * 1_000).toISOString(),
}))

const VUserAgents = [
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0 Safari/537.36 Edg/142.0',
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14.0; rv:133.0) Gecko/20100101 Firefox/133.0',
  'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0 Mobile Safari/537.36',
  null,
]

function FFormatDocumentList(): string[] {
  return VDocuments.map(
    (VDocument) =>
      `${FDocumentTitle(VDocument.title)} · ${FRelativeTime(VDocument.updatedAt, VNow)}`,
  )
}

function FFormatSessions(): string[] {
  return Array.from({ length: 20 }, (_, VIndex) => {
    const VUserAgent = VUserAgents[VIndex % VUserAgents.length] ?? null
    return `${FDeviceName(VUserAgent)} · ${FFormatDate(VDocuments[VIndex]?.updatedAt ?? '')}`
  })
}

describe('document and session formatting', () => {
  test('document list', async ({ bench }) => {
    const VReference = FFormatDocumentList()
    expect(VReference[0]).toBe('Sem título · agora')
    expect(VReference).toHaveLength(100)
    await bench('format a page of 100 documents', () => {
      FFormatDocumentList()
    }).run(VRunOptions)
    expect(FFormatDocumentList()).toEqual(VReference)
  })

  test('session list', async ({ bench }) => {
    const VReference = FFormatSessions()
    expect(VReference[0]).toMatch(/^Chrome no Linux · /)
    expect(VReference[5]).toMatch(/^Dispositivo desconhecido · /)
    await bench('format 20 sessions', () => {
      FFormatSessions()
    }).run(VRunOptions)
    expect(FFormatSessions()).toEqual(VReference)
  })
})
