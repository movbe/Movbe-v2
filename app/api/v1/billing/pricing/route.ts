import { NextRequest, NextResponse } from 'next/server'

import { getServerT } from '@/lib/i18n/server'
import { isMercadoPagoConfigured } from '@/lib/billing/mercadopago'
import { chargeAmount, getChargeConfig, PAID_PLANS, PLAN_INFO } from '@/lib/billing/plans'

export const runtime = 'nodejs'
// Read the env at request time, not at build time
export const dynamic = 'force-dynamic'

export interface PricingResponse {
  currency: string
  paymentsEnabled: boolean
  plans: Array<{
    tier: (typeof PAID_PLANS)[number]
    name: string
    usdPerMonth: number
    perSeat: boolean
    /** Feature texts in the visitor's language */
    highlights: string[]
    /** Translation keys of `highlights`, so the page can follow a language switch */
    highlightKeys: string[]
    /** Monthly charge for one unit (one seat for Business) in `currency` */
    chargePerUnit: number
  }>
}

/** Public: plan list with USD list prices and the amount actually charged. */
export async function GET(request: NextRequest) {
  const t = getServerT(request)
  const config = getChargeConfig()
  const body: PricingResponse = {
    currency: config.currency,
    paymentsEnabled: isMercadoPagoConfigured(),
    plans: PAID_PLANS.map(tier => ({
      tier,
      ...PLAN_INFO[tier],
      highlights: PLAN_INFO[tier].highlights.map(key => t(key)),
      highlightKeys: PLAN_INFO[tier].highlights,
      chargePerUnit: chargeAmount(tier, 1, config),
    })),
  }
  return NextResponse.json(body, {
    // The texts depend on the visitor's language
    headers: { 'cache-control': 'private, max-age=300', vary: 'Cookie, Accept-Language' },
  })
}
