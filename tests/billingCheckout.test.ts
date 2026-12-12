import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { startCheckout } = vi.hoisted(() => ({ startCheckout: vi.fn() }))

vi.mock('@/lib/auth/verifyFirebaseToken', () => ({
  getRequestUser: async (req: NextRequest) =>
    req.headers.get('authorization')
      ? { uid: 'user-1', email: 'buyer@movbe.test', name: 'Ana' }
      : null,
}))
vi.mock('@/lib/shares/shareStore', () => ({ ensureProfile: async () => {} }))
vi.mock('@/lib/utils/apiRateLimit', () => ({
  checkRateLimit: async () => ({ allowed: true }),
  rateLimitHeaders: () => ({}),
  RATE_LIMITS: { billingUser: {} },
}))
vi.mock('@/lib/billing/service', () => ({
  startCheckout: (...a: unknown[]) => startCheckout(...a),
}))

import { POST } from '@/app/api/v1/billing/checkout/route'

const checkout = (body: object, auth = true) =>
  POST(
    new NextRequest('https://movbe.test/api/v1/billing/checkout', {
      method: 'POST',
      body: JSON.stringify(body),
      headers: {
        'content-type': 'application/json',
        ...(auth ? { authorization: 'Bearer t' } : {}),
      },
    })
  )

describe('POST /api/v1/billing/checkout', () => {
  beforeEach(() => {
    vi.stubEnv('MP_ACCESS_TOKEN', 'test')
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://www.movbe.com.co')
    startCheckout.mockResolvedValue({ checkoutUrl: 'https://mp.test/c', subscriptionId: 's' })
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    startCheckout.mockReset()
  })

  it('requires sign-in', async () => {
    expect((await checkout({ plan: 'pro' }, false)).status).toBe(401)
  })

  it('is off until Mercado Pago is configured', async () => {
    vi.stubEnv('MP_ACCESS_TOKEN', '')
    expect((await checkout({ plan: 'pro' })).status).toBe(503)
  })

  it('returns the checkout URL, paying with the account email by default', async () => {
    const res = await checkout({ plan: 'pro', seats: 9 })
    expect(await res.json()).toEqual({ checkoutUrl: 'https://mp.test/c', subscriptionId: 's' })
    expect(startCheckout).toHaveBeenCalledWith({
      userId: 'user-1',
      payerEmail: 'buyer@movbe.test',
      plan: 'pro',
      seats: 1,
      backUrl: 'https://www.movbe.com.co/billing/return',
    })
  })

  it('accepts a different Mercado Pago email and rejects invalid ones', async () => {
    await checkout({ plan: 'business', seats: 3, payerEmail: ' otro@mp.test ' })
    expect(startCheckout).toHaveBeenCalledWith(
      expect.objectContaining({ payerEmail: 'otro@mp.test', seats: 3 })
    )
    expect((await checkout({ plan: 'pro', payerEmail: 'nope' })).status).toBe(400)
  })

  it('rejects unknown plans, Enterprise and bad seat counts', async () => {
    expect((await checkout({ plan: 'enterprise' })).status).toBe(400)
    expect((await checkout({ plan: 'gold' })).status).toBe(400)
    expect((await checkout({ plan: 'business', seats: 0 })).status).toBe(400)
    expect(startCheckout).not.toHaveBeenCalled()
  })
})
