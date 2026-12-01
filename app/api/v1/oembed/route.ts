import { NextRequest, NextResponse } from 'next/server'

import { fetchVideoOEmbed } from '@/lib/shares/oembed'
import { parseSafeHttpUrl } from '@/lib/shares/validation'
import {
  checkRateLimit,
  getClientIp,
  RATE_LIMITS,
  rateLimitHeaders,
} from '@/lib/utils/apiRateLimit'

export const runtime = 'nodejs'

export async function GET(request: NextRequest) {
  const url = request.nextUrl.searchParams.get('url')
  if (!url) {
    return NextResponse.json({ error: 'Missing url query parameter' }, { status: 400 })
  }

  if (!parseSafeHttpUrl(url)) {
    return NextResponse.json({ error: 'Invalid http(s) URL' }, { status: 400 })
  }

  const rl = await checkRateLimit(RATE_LIMITS.oembedIp, getClientIp(request))
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many requests' },
      { status: 429, headers: rateLimitHeaders(rl) }
    )
  }

  // sourceVideoUrl is server-only (used for C2 clip cutting)
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { sourceVideoUrl, ...metadata } = await fetchVideoOEmbed(url)
  return NextResponse.json(metadata)
}
