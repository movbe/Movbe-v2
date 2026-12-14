import { describe, expect, it } from 'vitest'

import { isPublicRoute } from '@/lib/publicRoutes'

describe('isPublicRoute', () => {
  it('lets share recipients open voice previews without an account', () => {
    expect(isPublicRoute('/v/eH7GMCq5')).toBe(true)
    expect(isPublicRoute('/p/eH7GMCq5')).toBe(true)
  })

  it('keeps pricing, invites and the share page reachable when signed out', () => {
    expect(isPublicRoute('/pricing')).toBe(true)
    expect(isPublicRoute('/team/join')).toBe(true)
    expect(isPublicRoute('/share')).toBe(true)
  })

  it('protects account pages', () => {
    expect(isPublicRoute('/billing')).toBe(false)
    expect(isPublicRoute('/settings')).toBe(false)
    expect(isPublicRoute('/upload')).toBe(false)
    expect(isPublicRoute('/vault')).toBe(false)
    expect(isPublicRoute(null)).toBe(false)
  })
})
