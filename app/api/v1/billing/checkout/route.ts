import { NextRequest, NextResponse } from 'next/server'

import { parsePlanRequest, withBillingUser } from '@/lib/billing/http'
import { startCheckout } from '@/lib/billing/service'

export const runtime = 'nodejs'

/** Starts a Mercado Pago subscription checkout and returns the URL to send the user to. */
export async function POST(request: NextRequest) {
  return withBillingUser(
    request,
    async user => NextResponse.json(await startCheckout(await parsePlanRequest(request, user))),
    { write: true }
  )
}
