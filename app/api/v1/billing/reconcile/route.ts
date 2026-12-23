import crypto from 'crypto'

import { NextRequest, NextResponse } from 'next/server'

import { isMercadoPagoConfigured } from '@/lib/billing/mercadopago'
import { reconcileSubscriptions } from '@/lib/billing/service'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

/** Stop starting new checks with this much of maxDuration left. */
const TIME_BUDGET_MS = 50_000

function authorized(request: NextRequest, secret: string): boolean {
  const given = Buffer.from(request.headers.get('authorization') ?? '')
  const wanted = Buffer.from(`Bearer ${secret}`)
  return given.length === wanted.length && crypto.timingSafeEqual(given, wanted)
}

/**
 * Daily job (vercel.json "crons"): re-reads subscriptions whose renewal is due from
 * Mercado Pago, so a missed webhook never costs a paying customer their plan.
 * Vercel sends `Authorization: Bearer $CRON_SECRET` with every cron request.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim()
  if (!secret) {
    return NextResponse.json({ error: 'CRON_SECRET is not configured' }, { status: 503 })
  }
  if (!authorized(request, secret)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!isMercadoPagoConfigured()) {
    return NextResponse.json({ ok: true, skipped: 'Mercado Pago is not configured' })
  }
  const result = await reconcileSubscriptions({ deadline: Date.now() + TIME_BUDGET_MS })
  return NextResponse.json({ ok: true, ...result })
}
