import type { NextRequest } from 'next/server'
import { describe, expect, it } from 'vitest'

import { checkRateLimit, getClientIp } from '@/lib/utils/apiRateLimit'

describe('checkRateLimit (in-memory fallback without Supabase)', () => {
  it('allows up to the limit then blocks within the window', async () => {
    const rule = { name: `test:${Math.random()}`, limit: 3, windowSeconds: 60 }
    const results = []
    for (let i = 0; i < 5; i++) results.push((await checkRateLimit(rule, 'user-1')).allowed)
    expect(results).toEqual([true, true, true, false, false])
  })

  it('tracks identifiers independently and reports Retry-After', async () => {
    const rule = { name: `test:${Math.random()}`, limit: 1, windowSeconds: 60 }
    expect((await checkRateLimit(rule, 'a')).allowed).toBe(true)
    const blocked = await checkRateLimit(rule, 'a')
    expect(blocked.allowed).toBe(false)
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0)
    expect(blocked.retryAfterSeconds).toBeLessThanOrEqual(60)
    expect((await checkRateLimit(rule, 'b')).allowed).toBe(true)
  })
})

describe('getClientIp', () => {
  const req = (headers: Record<string, string>) =>
    ({ headers: new Headers(headers) }) as unknown as NextRequest

  it('uses the first x-forwarded-for entry', () => {
    expect(getClientIp(req({ 'x-forwarded-for': '1.2.3.4, 10.0.0.1' }))).toBe('1.2.3.4')
  })

  it('falls back to x-real-ip, then "unknown"', () => {
    expect(getClientIp(req({ 'x-real-ip': '5.6.7.8' }))).toBe('5.6.7.8')
    expect(getClientIp(req({}))).toBe('unknown')
  })
})
