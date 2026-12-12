import { describe, expect, it } from 'vitest'
import { FBuildApp } from '../../app'
import { FRedactLinkToken, VLoggerOptions } from './logger-options'

describe('FRedactLinkToken', () => {
  it('hides the token and keeps the rest of the URL', () => {
    expect(FRedactLinkToken('/documents/1?link=secret&a=1')).toBe(
      '/documents/1?link=[redacted]&a=1',
    )
    expect(FRedactLinkToken('/documents/1?a=1&link=secret')).toBe(
      '/documents/1?a=1&link=[redacted]',
    )
    expect(FRedactLinkToken('/documents?page=2')).toBe('/documents?page=2')
  })

  it('keeps the token out of the request log', async () => {
    const VLines: string[] = []
    const VApp = FBuildApp({
      logger: { ...VLoggerOptions, stream: { write: (VLine: string) => void VLines.push(VLine) } },
    })
    await VApp.inject({ method: 'GET', url: '/health?link=secret' })
    await VApp.close()

    expect(VLines.join('')).toContain('/health?link=[redacted]')
    expect(VLines.join('')).not.toContain('secret')
  })
})
