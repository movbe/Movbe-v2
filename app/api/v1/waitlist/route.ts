import { NextRequest, NextResponse } from 'next/server'

import { getServerT } from '@/lib/i18n/server'
import { getSupabaseAdminClient, getSupabaseServerClient } from '@/lib/supabase/server'
import {
  checkRateLimit,
  getClientIp,
  RATE_LIMITS,
  rateLimitHeaders,
} from '@/lib/utils/apiRateLimit'

export async function POST(request: NextRequest) {
  const t = getServerT()
  try {
    const rl = await checkRateLimit(RATE_LIMITS.waitlistIp, getClientIp(request))
    if (!rl.allowed) {
      return NextResponse.json(
        { error: t('waitlist.api.tooManyRequests') },
        { status: 429, headers: rateLimitHeaders(rl) }
      )
    }

    const body = (await request.json()) as {
      name?: string
      email?: string
      role?: string
      answers?: string
      source?: string
      privacyAccepted?: boolean
      promotionalConsent?: boolean
    }

    const name = body.name?.trim().slice(0, 120)
    const email = body.email?.trim().toLowerCase().slice(0, 254)

    if (!name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: t('waitlist.api.invalidInput') }, { status: 400 })
    }

    const supabase = getSupabaseAdminClient() ?? (await getSupabaseServerClient())
    if (!supabase) {
      return NextResponse.json({ error: t('waitlist.api.unavailable') }, { status: 503 })
    }

    const { data, error } = await supabase
      .from('waitlist')
      .insert({
        name,
        email,
        role: body.role || 'user',
        answers: body.answers?.trim() || '',
        privacy_accepted: Boolean(body.privacyAccepted),
        promotional_consent: Boolean(body.promotionalConsent),
        source: body.source?.slice(0, 80) || 'rompehielo_waitlist_form',
      })
      .select('id')
      .single()

    if (error) {
      // eslint-disable-next-line no-console
      console.error('[movbe] waitlist insert failed:', error.message)
      return NextResponse.json({ error: t('waitlist.api.failed') }, { status: 500 })
    }

    return NextResponse.json({ id: data.id })
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[movbe] waitlist request failed:', err)
    return NextResponse.json({ error: t('waitlist.api.failed') }, { status: 500 })
  }
}
