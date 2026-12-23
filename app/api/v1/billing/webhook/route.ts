import { NextRequest, NextResponse } from 'next/server'

import {
  getAuthorizedPayment,
  getPreapproval,
  toApprovedPayment,
  verifyWebhookSignature,
} from '@/lib/billing/mercadopago'
import { applyPreapproval, refreshPreapproval } from '@/lib/billing/service'
import { checkRateLimit, getClientIp, RATE_LIMITS } from '@/lib/utils/apiRateLimit'

export const runtime = 'nodejs'

/**
 * Mercado Pago notifications for subscriptions. The notification only says "something
 * changed": we always re-read the subscription from Mercado Pago's API before applying it,
 * and also verify the x-signature header when MP_WEBHOOK_SECRET is set.
 */
export async function POST(request: NextRequest) {
  const rl = await checkRateLimit(RATE_LIMITS.billingWebhookIp, getClientIp(request))
  if (!rl.allowed) return NextResponse.json({ error: 'Too many requests' }, { status: 429 })

  const url = request.nextUrl
  const body = (await request.json().catch(() => ({}))) as {
    type?: string
    topic?: string
    data?: { id?: string | number }
  }
  const type =
    body.type || body.topic || url.searchParams.get('type') || url.searchParams.get('topic')
  const dataId = String(
    url.searchParams.get('data.id') ?? body.data?.id ?? url.searchParams.get('id') ?? ''
  )

  const secret = process.env.MP_WEBHOOK_SECRET?.trim()
  if (secret) {
    const valid = verifyWebhookSignature({
      signatureHeader: request.headers.get('x-signature'),
      requestId: request.headers.get('x-request-id'),
      dataId: url.searchParams.get('data.id') ?? (dataId || null),
      secret,
    })
    if (!valid) return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })
  }

  if (!dataId || !/^[\w-]{1,64}$/.test(dataId)) {
    return NextResponse.json({ ok: true, ignored: 'no id' })
  }

  try {
    if (type === 'subscription_preapproval' || type === 'preapproval') {
      await refreshPreapproval(await getPreapproval(dataId))
    } else if (type === 'subscription_authorized_payment' || type === 'authorized_payment') {
      const payment = await getAuthorizedPayment(dataId)
      if (payment.preapproval_id) {
        await applyPreapproval(
          await getPreapproval(payment.preapproval_id),
          toApprovedPayment(payment),
          [payment]
        )
      }
    } else {
      return NextResponse.json({ ok: true, ignored: type ?? 'unknown' })
    }
    return NextResponse.json({ ok: true })
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[movbe] Mercado Pago webhook failed:', err)
    // Non-2xx makes Mercado Pago retry the notification later
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 })
  }
}
