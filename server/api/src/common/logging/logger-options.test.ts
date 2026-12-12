import { describe, expect, it } from 'vitest'
import { FBuildApp } from '../../app'
import { FRedactLinkToken, VLoggerOptions } from './logger-options'

describe('FRedactLinkToken', () => {
  it('hides share link and auth tokens and keeps the rest of the URL', () => {
    expect(FRedactLinkToken('/documents/1?link=secret&a=1')).toBe(
      '/documents/1?link=[redacted]&a=1',
    )
    expect(FRedactLinkToken('/documents/1?a=1&link=secret')).toBe(
      '/documents/1?a=1&link=[redacted]',
    )
    expect(FRedactLinkToken('/api/auth/verify-email?token=verify-secret&callbackURL=/home')).toBe(
      '/api/auth/verify-email?token=[redacted]&callbackURL=/home',
    )
    expect(FRedactLinkToken('/api/auth/reset-password/reset-secret?callbackURL=/reset')).toBe(
      '/api/auth/reset-password/[redacted]?callbackURL=/reset',
    )
    expect(FRedactLinkToken('/documents?page=2')).toBe('/documents?page=2')
  })

  it('keeps sensitive tokens out of the request log', async () => {
    const VLines: string[] = []
    const VApp = FBuildApp({
      logger: { ...VLoggerOptions, stream: { write: (VLine: string) => void VLines.push(VLine) } },
    })
    await VApp.inject({ method: 'GET', url: '/health?link=secret&token=auth-secret' })
    await VApp.close()

    expect(VLines.join('')).toContain('/health?link=[redacted]&token=[redacted]')
    expect(VLines.join('')).not.toContain('secret')
  })
})
