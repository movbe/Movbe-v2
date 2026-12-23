import { NextRequest, NextResponse } from 'next/server'

import {
  getShareByShortId,
  getShareUnavailableReason,
  getShareVariant,
} from '@/lib/shares/shareStore'
import { isAllowedExistingAudioUrl, isValidShortId } from '@/lib/shares/validation'
import {
  checkRateLimit,
  getClientIp,
  RATE_LIMITS,
  rateLimitHeaders,
} from '@/lib/utils/apiRateLimit'

export const runtime = 'nodejs'

/** Vercel refuses function responses over 4.5 MB, so bigger files can't be proxied */
const MAX_PROXY_BYTES = 4.4 * 1024 * 1024

/**
 * Gives the browser a share's playable video file (real fragment + original sound + sharer
 * voice) to attach to the native share sheet (navigator.share({ files })).
 *
 * Normally redirects to the file in R2, so phones download it straight from storage (no
 * size limit, no function time). That needs CORS on the bucket (scripts/r2-cors.mjs).
 * `?proxy=1` streams it through this function instead, for files up to 4.4 MB: the
 * fallback when the direct download is blocked.
 * `?r=<token>` selects a P3 per-recipient variant.
 */
export async function GET(request: NextRequest, context: { params: { shortId: string } }) {
  const { shortId } = context.params
  if (!isValidShortId(shortId)) {
    return NextResponse.json({ error: 'Invalid shortId' }, { status: 400 })
  }

  const rl = await checkRateLimit(RATE_LIMITS.shareVideoIp, getClientIp(request))
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many requests' },
      { status: 429, headers: rateLimitHeaders(rl) }
    )
  }

  const share = await getShareByShortId(shortId)
  if (!share) {
    return NextResponse.json({ error: 'Share not found' }, { status: 404 })
  }
  if (await getShareUnavailableReason(share)) {
    return NextResponse.json({ error: 'Share no longer available' }, { status: 410 })
  }

  const token = request.nextUrl.searchParams.get('r')
  const variant = token ? await getShareVariant(share.id, token) : null
  const videoUrl = (variant ? variant.assets : share.assets).shareVideo
  if (!videoUrl) {
    return NextResponse.json({ error: 'This share has no video file' }, { status: 404 })
  }

  // Local dev store: the file is already served from our origin
  if (videoUrl.startsWith('/previews/')) {
    return NextResponse.redirect(new URL(videoUrl, request.url))
  }
  // Only ever hand out or proxy our own bucket (never arbitrary hosts)
  if (!isAllowedExistingAudioUrl(videoUrl)) {
    return NextResponse.json({ error: 'Video unavailable' }, { status: 404 })
  }

  if (request.nextUrl.searchParams.get('proxy') !== '1') {
    const redirect = NextResponse.redirect(videoUrl, 302)
    redirect.headers.set('cache-control', 'private, max-age=300')
    return redirect
  }

  const upstream = await fetch(videoUrl, { signal: AbortSignal.timeout(15_000) }).catch(() => null)
  if (!upstream?.ok || !upstream.body) {
    return NextResponse.json({ error: 'Video unavailable' }, { status: 502 })
  }

  const headers: Record<string, string> = {
    'content-type': 'video/mp4',
    'content-disposition': `attachment; filename="movbe-${shortId}.mp4"`,
    'cache-control': 'private, max-age=300',
  }
  const length = upstream.headers.get('content-length')
  if (length && Number(length) > MAX_PROXY_BYTES) {
    await upstream.body.cancel().catch(() => {})
    return NextResponse.json({ error: 'Video too large to proxy' }, { status: 413 })
  }
  if (length) headers['content-length'] = length

  return new NextResponse(upstream.body, { status: 200, headers })
}
