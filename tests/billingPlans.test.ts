import { describe, expect, it } from 'vitest'

import {
  addOneMonth,
  chargeAmount,
  isPaidPlanTier,
  monthlyUsd,
  normalizeSeats,
  resolveEffectiveTier,
  subscriptionGrantsAccess,
} from '@/lib/billing/plans'

const cop = { currency: 'COP', usdRate: 4000 }

describe('pricing', () => {
  it('uses the research-doc USD prices, per seat for Business', () => {
    expect(monthlyUsd('personal', 5)).toBe(6)
    expect(monthlyUsd('pro', 1)).toBe(19)
    expect(monthlyUsd('business', 3)).toBe(117)
  })

  it('converts to COP and rounds up to the next 100 pesos', () => {
    expect(chargeAmount('pro', 1, cop)).toBe(76000)
    expect(chargeAmount('business', 2, { currency: 'COP', usdRate: 3987.5 })).toBe(311100)
  })

  it('charges the USD list price when the currency is USD', () => {
    expect(chargeAmount('business', 2, { currency: 'USD', usdRate: 4000 })).toBe(78)
  })

  it('validates plans and seats', () => {
    expect(isPaidPlanTier('pro')).toBe(true)
    expect(isPaidPlanTier('enterprise')).toBe(false)
    expect(normalizeSeats('pro', 7)).toBe(1)
    expect(normalizeSeats('business', 4)).toBe(4)
    expect(normalizeSeats('business', 0)).toBeNull()
    expect(normalizeSeats('business', 2.5)).toBeNull()
    expect(normalizeSeats('business', 501)).toBeNull()
  })
})

describe('effective plan', () => {
  const now = new Date('2026-12-10T12:00:00Z')
  const paid = '2026-12-20T00:00:00Z'

  it('keeps paid access after cancelling until the paid period ends', () => {
    const sub = {
      plan_tier: 'pro' as const,
      status: 'cancelled' as const,
      access_until: '2026-12-20T00:00:00Z',
    }
    expect(subscriptionGrantsAccess(sub, now)).toBe(true)
    expect(subscriptionGrantsAccess({ ...sub, access_until: '2026-12-01T00:00:00Z' }, now)).toBe(
      false
    )
    expect(subscriptionGrantsAccess({ ...sub, status: 'paused', access_until: null }, now)).toBe(
      false
    )
    expect(subscriptionGrantsAccess({ ...sub, status: 'pending', access_until: null }, now)).toBe(
      false
    )
  })

  it('needs a payment, and gives active subscriptions 10 days to retry a renewal', () => {
    const sub = { plan_tier: 'pro' as const, status: 'authorized' as const }
    expect(subscriptionGrantsAccess({ ...sub, access_until: null }, now)).toBe(false)
    expect(subscriptionGrantsAccess({ ...sub, access_until: '2026-12-05T00:00:00Z' }, now)).toBe(
      true
    )
    expect(subscriptionGrantsAccess({ ...sub, access_until: '2026-11-29T00:00:00Z' }, now)).toBe(
      false
    )
  })

  it('counts months by calendar day, clamped to short months', () => {
    expect(addOneMonth('2026-12-10T08:00:00.000Z')).toBe('2027-01-10T08:00:00.000Z')
    expect(addOneMonth('2027-01-31T08:00:00.000Z')).toBe('2027-02-28T08:00:00.000Z')
  })

  it('takes the highest of manual tier, own subscription and team seat', () => {
    expect(
      resolveEffectiveTier({
        profileTier: 'free',
        ownSubscriptions: [],
        teamSubscriptions: [],
        now,
      })
    ).toBe('free')
    expect(
      resolveEffectiveTier({
        profileTier: 'free',
        ownSubscriptions: [{ plan_tier: 'pro', status: 'authorized', access_until: paid }],
        teamSubscriptions: [],
        now,
      })
    ).toBe('pro')
    expect(
      resolveEffectiveTier({
        profileTier: 'personal',
        ownSubscriptions: [{ plan_tier: 'pro', status: 'authorized', access_until: paid }],
        teamSubscriptions: [{ plan_tier: 'business', status: 'authorized', access_until: paid }],
        now,
      })
    ).toBe('business')
    // Manual Enterprise deals are never downgraded by subscriptions
    expect(
      resolveEffectiveTier({
        profileTier: 'enterprise',
        ownSubscriptions: [{ plan_tier: 'personal', status: 'authorized', access_until: paid }],
        teamSubscriptions: [],
        now,
      })
    ).toBe('enterprise')
  })

  it('ignores inactive team subscriptions and non-Business team plans', () => {
    expect(
      resolveEffectiveTier({
        profileTier: 'free',
        ownSubscriptions: [],
        teamSubscriptions: [
          { plan_tier: 'business', status: 'paused', access_until: null },
          { plan_tier: 'pro', status: 'authorized', access_until: paid },
        ],
        now,
      })
    ).toBe('free')
  })
})
