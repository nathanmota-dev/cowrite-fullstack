import { describe, expect, it } from 'vitest'
import { FDocumentTitle, FRelativeTime } from './document-format'

describe('FDocumentTitle', () => {
  it('shows "Sem título" for an empty or blank title', () => {
    expect(FDocumentTitle('')).toBe('Sem título')
    expect(FDocumentTitle('   ')).toBe('Sem título')
    expect(FDocumentTitle('Plano')).toBe('Plano')
  })
})

describe('FRelativeTime', () => {
  const VNow = Date.parse('2026-12-11T12:00:00.000Z')

  it('says "agora" for less than a minute, then counts back in the largest unit', () => {
    expect(FRelativeTime('2026-12-11T11:59:30.000Z', VNow)).toBe('agora')
    expect(FRelativeTime('2026-12-11T11:55:00.000Z', VNow)).toBe('há 5 minutos')
    expect(FRelativeTime('2026-12-11T09:00:00.000Z', VNow)).toBe('há 3 horas')
    expect(FRelativeTime('2026-12-10T12:00:00.000Z', VNow)).toBe('ontem')
  })
})
