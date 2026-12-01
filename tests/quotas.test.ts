import { describe, expect, it } from 'vitest'

import { getPlanQuota, parseShareTone, PLAN_QUOTAS } from '@/lib/shares/quotas'

describe('plan quotas (pricing table §7.3)', () => {
  it('free plan is limited and branded', () => {
    const free = getPlanQuota('free')
    expect(free.monthlyShares).toBe(3)
    expect(free.maxAudioSeconds).toBe(5)
    expect(free.hideBranding).toBe(false)
    expect(free.voiceLibraryEnabled).toBe(false)
  })

  it('unknown or missing tiers fall back to free', () => {
    expect(getPlanQuota('platinum')).toBe(PLAN_QUOTAS.free)
    expect(getPlanQuota(null)).toBe(PLAN_QUOTAS.free)
  })

  it('features unlock by tier', () => {
    expect(getPlanQuota('personal').hideBranding).toBe(true)
    expect(getPlanQuota('pro').voiceLibraryEnabled).toBe(true)
    expect(getPlanQuota('pro').perRecipientEnabled).toBe(false)
    expect(getPlanQuota('business').perRecipientEnabled).toBe(true)
    expect(getPlanQuota('business').verticalCtaEnabled).toBe(true)
    expect(getPlanQuota('business').expiringPreviewsEnabled).toBe(false)
    expect(getPlanQuota('enterprise').expiringPreviewsEnabled).toBe(true)
  })

  it('higher tiers never lose a feature a lower tier has', () => {
    const order = ['free', 'personal', 'pro', 'business', 'enterprise'] as const
    for (let i = 1; i < order.length; i++) {
      const lower = PLAN_QUOTAS[order[i - 1]]
      const higher = PLAN_QUOTAS[order[i]]
      for (const key of Object.keys(lower) as Array<keyof typeof lower>) {
        if (typeof lower[key] === 'boolean' && lower[key]) expect(higher[key]).toBe(true)
      }
      expect(higher.maxAudioSeconds).toBeGreaterThanOrEqual(lower.maxAudioSeconds)
    }
  })
})

describe('parseShareTone (P4)', () => {
  it('accepts known tones and defaults to casual', () => {
    expect(parseShareTone('profesional')).toBe('profesional')
    expect(parseShareTone('familiar')).toBe('familiar')
    expect(parseShareTone('angry')).toBe('casual')
    expect(parseShareTone(null)).toBe('casual')
  })
})
