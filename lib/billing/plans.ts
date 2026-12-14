import type { PlanTier } from '@/lib/shares/quotas'

/** Plans that can be bought online (Enterprise is sold by contact). */
export type PaidPlanTier = 'personal' | 'pro' | 'business'
export const PAID_PLANS: PaidPlanTier[] = ['personal', 'pro', 'business']

export interface PaidPlanInfo {
  name: string
  /** Monthly list price in USD (per seat for Business), from the pricing research doc */
  usdPerMonth: number
  perSeat: boolean
  highlights: string[]
}

export const PLAN_INFO: Record<PaidPlanTier, PaidPlanInfo> = {
  personal: {
    name: 'Personal',
    usdPerMonth: 6,
    perSeat: false,
    highlights: ['30 videos con voz al mes', 'Notas de voz de hasta 15 s', 'Sin marca Movbe'],
  },
  pro: {
    name: 'Pro',
    usdPerMonth: 19,
    perSeat: false,
    highlights: [
      'Videos con voz ilimitados',
      'Voice Library: guarda y reutiliza tus intros',
      'Estadísticas de cada video',
      'Sin marca Movbe',
    ],
  },
  business: {
    name: 'Business',
    usdPerMonth: 39,
    perSeat: true,
    highlights: [
      'Todo lo de Pro para cada persona del equipo',
      'Links personalizados por destinatario',
      'Botones de acción: agendar, pagar, comprar',
      'Gestiona tu equipo e invita a tus asesores',
    ],
  },
}

export const MAX_SEATS = 500

export function isPaidPlanTier(value: unknown): value is PaidPlanTier {
  return typeof value === 'string' && (PAID_PLANS as string[]).includes(value)
}

/** Seats only apply to Business; other plans are always 1. */
export function normalizeSeats(plan: PaidPlanTier, raw: unknown): number | null {
  if (!PLAN_INFO[plan].perSeat) return 1
  const n = Number(raw ?? 1)
  if (!Number.isInteger(n) || n < 1 || n > MAX_SEATS) return null
  return n
}

export function monthlyUsd(plan: PaidPlanTier, seats: number): number {
  return PLAN_INFO[plan].usdPerMonth * (PLAN_INFO[plan].perSeat ? seats : 1)
}

export interface ChargeConfig {
  /** Currency Mercado Pago charges in (a Colombian account charges COP) */
  currency: string
  /** Pesos per USD used to convert the USD list price */
  usdRate: number
}

export function getChargeConfig(): ChargeConfig {
  const currency = (process.env.MP_CURRENCY || 'COP').trim().toUpperCase()
  const rate = Number(process.env.USD_COP_RATE)
  return { currency, usdRate: Number.isFinite(rate) && rate > 0 ? rate : 4000 }
}

/**
 * Amount actually charged per month. USD list prices are converted with USD_COP_RATE and
 * rounded up to the next 100 pesos; with MP_CURRENCY=USD the list price is used as is.
 */
export function chargeAmount(
  plan: PaidPlanTier,
  seats: number,
  config: ChargeConfig = getChargeConfig()
): number {
  const usd = monthlyUsd(plan, seats)
  if (config.currency === 'USD') return usd
  return Math.ceil((usd * config.usdRate) / 100) * 100
}

const TIER_RANK: Record<PlanTier, number> = {
  free: 0,
  personal: 1,
  pro: 2,
  business: 3,
  enterprise: 4,
}

export function higherTier(a: PlanTier, b: PlanTier): PlanTier {
  return TIER_RANK[b] > TIER_RANK[a] ? b : a
}

export type SubscriptionStatus = 'pending' | 'authorized' | 'paused' | 'cancelled'

export interface SubscriptionAccess {
  plan_tier: PaidPlanTier
  status: SubscriptionStatus
  access_until: string | null
}

/** Mercado Pago retries a failed renewal for up to 10 days; access is kept meanwhile. */
export const RENEWAL_GRACE_DAYS = 10

/**
 * `access_until` is the end of the last period that was really paid, so a subscription that
 * was never charged grants nothing. Only active ones get the renewal grace period.
 */
export function subscriptionGrantsAccess(sub: SubscriptionAccess, now = new Date()): boolean {
  if (sub.status === 'pending' || !sub.access_until) return false
  const grace = sub.status === 'authorized' ? RENEWAL_GRACE_DAYS * 24 * 3600 * 1000 : 0
  return Date.parse(sub.access_until) + grace > now.getTime()
}

/** Same day next month, clamped to the month's last day (Jan 31 -> Feb 28). */
export function addOneMonth(iso: string): string {
  const date = new Date(iso)
  const day = date.getUTCDate()
  date.setUTCMonth(date.getUTCMonth() + 1)
  if (date.getUTCDate() !== day) date.setUTCDate(0)
  return date.toISOString()
}

/**
 * Effective plan = highest of the manual profile tier, the user's own subscriptions and the
 * Business plan granted by an active team subscription.
 */
export function resolveEffectiveTier(params: {
  profileTier: PlanTier | null | undefined
  ownSubscriptions: SubscriptionAccess[]
  teamSubscriptions: SubscriptionAccess[]
  now?: Date
}): PlanTier {
  let tier: PlanTier =
    params.profileTier && params.profileTier in TIER_RANK ? params.profileTier : 'free'
  for (const sub of params.ownSubscriptions) {
    if (subscriptionGrantsAccess(sub, params.now)) tier = higherTier(tier, sub.plan_tier)
  }
  for (const sub of params.teamSubscriptions) {
    if (sub.plan_tier === 'business' && subscriptionGrantsAccess(sub, params.now)) {
      tier = higherTier(tier, 'business')
    }
  }
  return tier
}
