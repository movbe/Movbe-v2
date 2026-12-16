import { NextRequest, NextResponse } from 'next/server'

import { withBillingUser } from '@/lib/billing/http'
import { getPreapproval } from '@/lib/billing/mercadopago'
import { refreshPreapproval } from '@/lib/billing/service'
import { BillingError, getSubscriptionById, hasAccess } from '@/lib/billing/store'

export const runtime = 'nodejs'

/**
 * Called by the page Mercado Pago returns to (/billing/return?preapproval_id=...), so the
 * plan activates even if the webhook is delayed. Mercado Pago stays the source of truth.
 */
export async function POST(request: NextRequest) {
  return withBillingUser(
    request,
    async user => {
      const body = (await request.json().catch(() => ({}))) as { preapprovalId?: unknown }
      if (typeof body.preapprovalId !== 'string' || !/^[\w-]{6,64}$/.test(body.preapprovalId)) {
        throw new BillingError('billing.errors.invalidSubscription')
      }
      const pre = await getPreapproval(body.preapprovalId)
      const row =
        pre.external_reference && /^[0-9a-f-]{36}$/i.test(pre.external_reference)
          ? await getSubscriptionById(pre.external_reference)
          : null
      if (!row || row.userId !== user.uid)
        throw new BillingError('billing.errors.subscriptionNotFound', 404)
      const synced = await refreshPreapproval(pre)
      return NextResponse.json({
        status: synced?.status ?? pre.status,
        plan: synced?.planTier,
        // Authorized is not enough: the first charge must be collected
        active: Boolean(synced && hasAccess(synced)),
      })
    },
    { write: true }
  )
}
