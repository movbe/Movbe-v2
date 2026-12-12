import { NextRequest, NextResponse } from 'next/server'

import { getRequestUser, type VerifiedFirebaseUser } from '@/lib/auth/verifyFirebaseToken'
import { isMercadoPagoConfigured, MercadoPagoError } from '@/lib/billing/mercadopago'
import { isPaidPlanTier, normalizeSeats } from '@/lib/billing/plans'
import type { CheckoutRequest } from '@/lib/billing/service'
import { BillingError } from '@/lib/billing/store'
import { ensureProfile } from '@/lib/shares/shareStore'
import { checkRateLimit, RATE_LIMITS, rateLimitHeaders } from '@/lib/utils/apiRateLimit'

/**
 * Shared wrapper for signed-in billing/team endpoints: verifies the Firebase token,
 * rate limits writes per user, makes sure the profile row exists, and maps errors.
 */
export async function withBillingUser(
  request: NextRequest,
  handler: (user: VerifiedFirebaseUser) => Promise<NextResponse>,
  options: { write?: boolean } = {}
): Promise<NextResponse> {
  const user = await getRequestUser(request)
  if (!user) {
    return NextResponse.json({ error: 'Inicia sesión para continuar.' }, { status: 401 })
  }
  if (options.write) {
    const rl = await checkRateLimit(RATE_LIMITS.billingUser, user.uid)
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Demasiadas solicitudes. Intenta de nuevo en un momento.' },
        { status: 429, headers: rateLimitHeaders(rl) }
      )
    }
  }
  try {
    await ensureProfile(user)
    return await handler(user)
  } catch (err) {
    if (err instanceof BillingError) {
      return NextResponse.json({ error: err.message }, { status: err.status })
    }
    if (err instanceof MercadoPagoError) {
      // eslint-disable-next-line no-console
      console.error('[movbe] Mercado Pago error:', err.status, err.message)
      return NextResponse.json(
        { error: 'Mercado Pago no pudo procesar la solicitud. Intenta de nuevo.' },
        { status: 502 }
      )
    }
    // eslint-disable-next-line no-console
    console.error('[movbe] Billing error:', err)
    return NextResponse.json({ error: 'Error procesando la solicitud.' }, { status: 500 })
  }
}

/** Validates the body shared by the checkout and plan-change endpoints. */
export async function parsePlanRequest(
  request: NextRequest,
  user: VerifiedFirebaseUser
): Promise<CheckoutRequest> {
  if (!isMercadoPagoConfigured()) {
    throw new BillingError('Los pagos aún no están habilitados.', 503)
  }
  const body = (await request.json().catch(() => ({}))) as {
    plan?: unknown
    seats?: unknown
    payerEmail?: unknown
  }
  if (!isPaidPlanTier(body.plan)) throw new BillingError('Plan no válido.')
  const seats = normalizeSeats(body.plan, body.seats)
  if (!seats) throw new BillingError('Número de asientos no válido.')

  // Mercado Pago rejects the payment unless this is the email of the paying account
  const typed = typeof body.payerEmail === 'string' ? body.payerEmail.trim() : ''
  const payerEmail = typed || user.email || ''
  if (payerEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payerEmail)) {
    throw new BillingError('Escribe el correo de tu cuenta de Mercado Pago.')
  }
  return {
    userId: user.uid,
    payerEmail,
    plan: body.plan,
    seats,
    backUrl: `${appBaseUrl(request)}/billing/return`,
  }
}

export function appBaseUrl(request: NextRequest): string {
  return (process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin).replace(/\/+$/, '')
}
