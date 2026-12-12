import { NextResponse } from 'next/server'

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
    highlights: string[]
    /** Monthly charge for one unit (one seat for Business) in `currency` */
    chargePerUnit: number
  }>
}

/** Public: plan list with USD list prices and the amount actually charged. */
export async function GET() {
  const config = getChargeConfig()
  const body: PricingResponse = {
    currency: config.currency,
    paymentsEnabled: isMercadoPagoConfigured(),
    plans: PAID_PLANS.map(tier => ({
      tier,
      ...PLAN_INFO[tier],
      chargePerUnit: chargeAmount(tier, 1, config),
    })),
  }
  return NextResponse.json(body, { headers: { 'cache-control': 'public, max-age=300' } })
}
