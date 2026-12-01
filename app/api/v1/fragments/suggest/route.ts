import { NextRequest, NextResponse } from 'next/server'

import { getRequestUser } from '@/lib/auth/verifyFirebaseToken'
import { suggestFragments } from '@/lib/shares/fragmentSuggester'
import { fetchVideoOEmbed } from '@/lib/shares/oembed'
import { isLocalStoreMode } from '@/lib/shares/shareStore'
import { parseSafeHttpUrl } from '@/lib/shares/validation'
import {
  checkRateLimit,
  getClientIp,
  RATE_LIMITS,
  rateLimitHeaders,
} from '@/lib/utils/apiRateLimit'

export const runtime = 'nodejs'
export const maxDuration = 60

/**
 * P7: AI fragment suggestions. Returns candidates only — the sharer must pick one
 * (human-in-the-loop), and nothing is applied automatically.
 */
export async function POST(request: NextRequest) {
  const authUser = await getRequestUser(request)
  if (!authUser && !isLocalStoreMode()) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const rl = await checkRateLimit(
    RATE_LIMITS.fragmentSuggestUser,
    authUser?.uid ?? `ip:${getClientIp(request)}`
  )
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Demasiadas solicitudes. Intenta de nuevo en un momento.' },
      { status: 429, headers: rateLimitHeaders(rl) }
    )
  }

  if (!process.env.OPENAI_API_KEY) {
    return NextResponse.json(
      { error: 'Las sugerencias con IA no están configuradas.' },
      { status: 503 }
    )
  }

  const body = (await request.json().catch(() => ({}))) as { url?: unknown }
  const url = typeof body.url === 'string' ? body.url.trim() : ''
  if (!url || !parseSafeHttpUrl(url)) {
    return NextResponse.json({ error: 'Valid http(s) url is required' }, { status: 400 })
  }

  const oembed = await fetchVideoOEmbed(url)
  if (!oembed.sourceVideoUrl || !oembed.duration || oembed.duration < 4) {
    return NextResponse.json(
      {
        error:
          'Las sugerencias con IA solo están disponibles para videos públicos subidos a Movbe.',
      },
      { status: 422 }
    )
  }

  try {
    const suggestions = await suggestFragments({
      videoUrl: oembed.sourceVideoUrl,
      durationSec: oembed.duration,
      title: oembed.title,
    })
    return NextResponse.json({ suggestions })
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[movbe] fragment suggestion failed:', err)
    return NextResponse.json({ error: 'No se pudieron generar sugerencias.' }, { status: 502 })
  }
}
