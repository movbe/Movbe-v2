import { NextRequest, NextResponse } from 'next/server'

import { getRequestUser, type VerifiedUser } from '@/lib/auth/requestUser'
import { isMercadoPagoConfigured, MercadoPagoError } from '@/lib/billing/mercadopago'
import { isPaidPlanTier, normalizeSeats } from '@/lib/billing/plans'
import type { CheckoutRequest } from '@/lib/billing/service'
import { BillingError } from '@/lib/billing/store'
import { LOCALE_COOKIE, resolveLocale } from '@/lib/i18n/config'
import { getServerT } from '@/lib/i18n/server'
import { ensureProfile } from '@/lib/shares/shareStore'
import { checkRateLimit, RATE_LIMITS, rateLimitHeaders } from '@/lib/utils/apiRateLimit'

/**
 * Shared wrapper for signed-in billing/team endpoints: verifies the access token,
 * rate limits writes per user, makes sure the profile row exists, and maps errors.
 */
export async function withBillingUser(
  request: NextRequest,
  handler: (user: VerifiedUser) => Promise<NextResponse>,
  options: { write?: boolean } = {}
): Promise<NextResponse> {
  const t = requestT(request)
  const user = await getRequestUser(request)
  if (!user) {
    return NextResponse.json({ error: t('billing.errors.signIn') }, { status: 401 })
  }
  if (options.write) {
    const rl = await checkRateLimit(RATE_LIMITS.billingUser, user.uid)
    if (!rl.allowed) {
      return NextResponse.json(
        { error: t('billing.errors.tooManyRequests') },
        { status: 429, headers: rateLimitHeaders(rl) }
      )
    }
  }
  try {
    await ensureProfile(user)
    return await handler(user)
  } catch (err) {
    if (err instanceof BillingError) {
      return NextResponse.json({ error: t(err.message, err.params) }, { status: err.status })
    }
    if (err instanceof MercadoPagoError) {
      // eslint-disable-next-line no-console
      console.error('[movbe] Mercado Pago error:', err.status, err.message)
      return NextResponse.json({ error: t('billing.errors.mercadoPago') }, { status: 502 })
    }
    // eslint-disable-next-line no-console
    console.error('[movbe] Billing error:', err)
    return NextResponse.json({ error: t('billing.errors.generic') }, { status: 500 })
  }
}

/** Validates the body shared by the checkout and plan-change endpoints. */
export async function parsePlanRequest(
  request: NextRequest,
  user: VerifiedUser
): Promise<CheckoutRequest> {
  if (!isMercadoPagoConfigured()) {
    throw new BillingError('billing.errors.paymentsDisabled', 503)
  }
  const body = (await request.json().catch(() => ({}))) as {
    plan?: unknown
    seats?: unknown
    payerEmail?: unknown
  }
  if (!isPaidPlanTier(body.plan)) throw new BillingError('billing.errors.invalidPlan')
  const seats = normalizeSeats(body.plan, body.seats)
  if (!seats) throw new BillingError('billing.errors.invalidSeats')

  // Mercado Pago rejects the payment unless this is the email of the paying account
  const typed = typeof body.payerEmail === 'string' ? body.payerEmail.trim() : ''
  const payerEmail = typed || user.email || ''
  if (payerEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payerEmail)) {
    throw new BillingError('billing.errors.payerEmail')
  }
  return {
    userId: user.uid,
    payerEmail,
    plan: body.plan,
    seats,
    backUrl: `${appBaseUrl(request)}/billing/return`,
  }
}

/** Translate function in the language of this request (saved choice, else Accept-Language). */
export function requestT(request: NextRequest) {
  return getServerT(
    resolveLocale(request.cookies.get(LOCALE_COOKIE)?.value, request.headers.get('accept-language'))
  )
}

export function appBaseUrl(request: NextRequest): string {
  return (process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin).replace(/\/+$/, '')
}
