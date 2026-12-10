export type PlanTier = 'free' | 'personal' | 'pro' | 'business' | 'enterprise'

/**
 * Plan limits and feature flags, following the pricing table in
 * "Movbe — Investigación Profundizada v2.0" §7.3:
 *   Free 0 · Personal 6 · Pro 19 · Business 39/seat · Enterprise custom.
 */
export interface PlanQuotaConfig {
  monthlyShares: number | null // null = unlimited
  maxAudioSeconds: number
  /** P12 voice library (Pro+) */
  voiceLibraryEnabled: boolean
  /** No "Compartido con Movbe" branding on previews (Personal+) */
  hideBranding: boolean
  /** P8 vertical CTA button (Business+) */
  verticalCtaEnabled: boolean
  /** P3 per-recipient personalized previews (Business+) */
  perRecipientEnabled: boolean
  /** P9 expiring / view-limited previews (Enterprise) */
  expiringPreviewsEnabled: boolean
}

export const PLAN_QUOTAS: Record<PlanTier, PlanQuotaConfig> = {
  free: {
    monthlyShares: 3,
    maxAudioSeconds: 5,
    voiceLibraryEnabled: false,
    hideBranding: false,
    verticalCtaEnabled: false,
    perRecipientEnabled: false,
    expiringPreviewsEnabled: false,
  },
  personal: {
    monthlyShares: 30,
    maxAudioSeconds: 15,
    voiceLibraryEnabled: false,
    hideBranding: true,
    verticalCtaEnabled: false,
    perRecipientEnabled: false,
    expiringPreviewsEnabled: false,
  },
  pro: {
    monthlyShares: null,
    maxAudioSeconds: 15,
    voiceLibraryEnabled: true,
    hideBranding: true,
    verticalCtaEnabled: false,
    perRecipientEnabled: false,
    expiringPreviewsEnabled: false,
  },
  business: {
    monthlyShares: null,
    maxAudioSeconds: 15,
    voiceLibraryEnabled: true,
    hideBranding: true,
    verticalCtaEnabled: true,
    perRecipientEnabled: true,
    expiringPreviewsEnabled: false,
  },
  enterprise: {
    monthlyShares: null,
    maxAudioSeconds: 30,
    voiceLibraryEnabled: true,
    hideBranding: true,
    verticalCtaEnabled: true,
    perRecipientEnabled: true,
    expiringPreviewsEnabled: true,
  },
}

export function getPlanQuota(tier?: string | null): PlanQuotaConfig {
  if (tier && tier in PLAN_QUOTAS) {
    return PLAN_QUOTAS[tier as PlanTier]
  }
  return PLAN_QUOTAS.free
}

/** P4: sharer-selected tone (manual mode, per the technical doc's MVP recommendation) */
export type ShareTone = 'profesional' | 'casual' | 'familiar'
export const SHARE_TONES: ShareTone[] = ['profesional', 'casual', 'familiar']

/** P4: 'auto' infers the tone from the voice note (see toneClassifier) */
export type ShareToneChoice = ShareTone | 'auto'

export function parseShareToneChoice(value: unknown): ShareToneChoice {
  return value === 'auto' ? 'auto' : parseShareTone(value)
}

export function parseShareTone(value: unknown): ShareTone {
  return SHARE_TONES.includes(value as ShareTone) ? (value as ShareTone) : 'casual'
}

/** P9 limits */
export const MAX_EXPIRY_HOURS = 24 * 30
export const MAX_VIEW_LIMIT = 100
/** P3 limit */
export const MAX_RECIPIENT_VARIANTS = 25
