import { NextRequest, NextResponse } from 'next/server'

import { parsePlanRequest, withBillingUser } from '@/lib/billing/http'
import { changePlan } from '@/lib/billing/service'

export const runtime = 'nodejs'

/** Upgrades return a checkout URL; downgrades apply with the next payment. */
export async function POST(request: NextRequest) {
  return withBillingUser(
    request,
    async user => NextResponse.json(await changePlan(await parsePlanRequest(request, user))),
    { write: true }
  )
}
