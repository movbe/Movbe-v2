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

/**
 * Serves a share's playable video file (real fragment + original sound + sharer voice)
 * from our own origin, so the browser can attach it to the native share sheet
 * (navigator.share({ files })) without needing CORS on the storage bucket.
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
  // Only ever proxy our own bucket (stored URLs are ours, but never fetch arbitrary hosts)
  if (!isAllowedExistingAudioUrl(videoUrl)) {
    return NextResponse.json({ error: 'Video unavailable' }, { status: 404 })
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
  if (length) headers['content-length'] = length

  return new NextResponse(upstream.body, { status: 200, headers })
}
