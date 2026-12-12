import { describe, expect, it } from 'vitest'
import {
  FExtractPathname,
  FRedactSensitiveUrl,
  FResolveAuthRoute,
  FResolveRouteTemplate,
  FShouldIgnoreTrace,
} from './route-normalizer'

describe('route-normalizer', () => {
  describe('FRedactSensitiveUrl', () => {
    it('redacts link and token query parameters while preserving other parameters', () => {
      expect(FRedactSensitiveUrl('/documents/1?link=secret&page=2')).toBe(
        '/documents/1?link=[redacted]&page=2',
      )
      expect(FRedactSensitiveUrl('/api/auth/verify-email?token=abc123&callbackURL=/home')).toBe(
        '/api/auth/verify-email?token=[redacted]&callbackURL=/home',
      )
      expect(FRedactSensitiveUrl('/api/auth/magic-link/verify?callbackURL=/home&token=xyz')).toBe(
        '/api/auth/magic-link/verify?callbackURL=/home&token=[redacted]',
      )
    })

    it('redacts the path token of Better Auth reset-password links', () => {
      expect(
        FRedactSensitiveUrl('/api/auth/reset-password/secret-token-value?callbackURL=/reset'),
      ).toBe('/api/auth/reset-password/[redacted]?callbackURL=/reset')
    })

    it('leaves safe URLs untouched', () => {
      expect(FRedactSensitiveUrl('/documents?scope=owned&page=1')).toBe(
        '/documents?scope=owned&page=1',
      )
      expect(FRedactSensitiveUrl('/api/auth/reset-password')).toBe('/api/auth/reset-password')
    })
  })

  describe('FExtractPathname', () => {
    it('removes query strings and fragments', () => {
      expect(FExtractPathname('/documents/1?link=secret#top')).toBe('/documents/1')
      expect(FExtractPathname('/health')).toBe('/health')
    })
  })

  describe('FResolveAuthRoute', () => {
    it('returns the exact route for known Better Auth endpoints', () => {
      expect(FResolveAuthRoute('/api/auth/sign-in/email')).toBe('/api/auth/sign-in/email')
      expect(FResolveAuthRoute('/api/auth/sign-up/email/')).toBe('/api/auth/sign-up/email')
      expect(FResolveAuthRoute('/api/auth/get-session')).toBe('/api/auth/get-session')
      expect(FResolveAuthRoute('/api/auth/sign-in/anonymous')).toBe('/api/auth/sign-in/anonymous')
    })

    it('normalizes reset-password token paths to a single template', () => {
      expect(FResolveAuthRoute('/api/auth/reset-password/some-secret-token')).toBe(
        '/api/auth/reset-password/:token',
      )
    })

    it('collapses unknown subpaths to /api/auth/* to bound cardinality', () => {
      expect(FResolveAuthRoute('/api/auth/unknown/12345')).toBe('/api/auth/*')
    })
  })

  describe('FResolveRouteTemplate', () => {
    it('refines /api/auth/* and collapses unmatched routes', () => {
      expect(FResolveRouteTemplate('/api/auth/*', '/api/auth/sign-in/magic-link')).toBe(
        '/api/auth/sign-in/magic-link',
      )
      expect(FResolveRouteTemplate('/documents/:documentId', '/documents/abc')).toBe(
        '/documents/:documentId',
      )
      expect(FResolveRouteTemplate(undefined, '/nope/123')).toBe('UNMATCHED')
    })
  })

  describe('FShouldIgnoreTrace', () => {
    it('ignores health, Scalar docs and Better Auth OpenAPI schema', () => {
      expect(FShouldIgnoreTrace('/health')).toBe(true)
      expect(FShouldIgnoreTrace('/docs')).toBe(true)
      expect(FShouldIgnoreTrace('/docs/openapi.json')).toBe(true)
      expect(FShouldIgnoreTrace('/api/auth/open-api/generate-schema')).toBe(true)
      expect(FShouldIgnoreTrace('/documents')).toBe(false)
      expect(FShouldIgnoreTrace('/api/auth/sign-in/email')).toBe(false)
    })
  })
})
