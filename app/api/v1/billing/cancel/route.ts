import { NextRequest, NextResponse } from 'next/server'

import { withBillingUser } from '@/lib/billing/http'
import { cancelAllSubscriptions } from '@/lib/billing/service'

export const runtime = 'nodejs'

/** Cancels the subscription in Mercado Pago; access lasts until the paid period ends. */
export async function POST(request: NextRequest) {
  return withBillingUser(
    request,
    async user =>
      NextResponse.json({ ok: true, accessUntil: await cancelAllSubscriptions(user.uid) }),
    { write: true }
  )
}
