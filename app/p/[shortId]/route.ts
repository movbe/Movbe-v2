import { NextRequest, NextResponse } from 'next/server'

import type { Locale } from '@/lib/i18n/config'
import { getRequestLocale, getServerT } from '@/lib/i18n/server'
import { reshareHeadline } from '@/lib/shares/reshareBadge'
import {
  getReshareCount,
  getShareByShortId,
  getShareUnavailableReason,
  getShareVariant,
  recordShareEvent,
  type ShareAssets,
} from '@/lib/shares/shareStore'
import { isValidShortId } from '@/lib/shares/validation'
import { checkRateLimit, getClientIp, RATE_LIMITS } from '@/lib/utils/apiRateLimit'

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function toAbsoluteUrl(assetUrl: string | undefined, origin: string): string {
  if (!assetUrl) return ''
  if (assetUrl.startsWith('http://') || assetUrl.startsWith('https://')) return assetUrl
  return `${origin}${assetUrl.startsWith('/') ? '' : '/'}${assetUrl}`
}

function redirectPage(params: {
  locale: Locale
  openingText: string
  continueText: string
  title: string
  description: string
  canonicalUrl: string
  tapUrl: string
  metaTags: string
}): string {
  const { locale, openingText, continueText, title, description, canonicalUrl, tapUrl, metaTags } =
    params
  return `<!DOCTYPE html>
<html lang="${locale}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <meta property="og:site_name" content="Movbe" />
  <meta property="og:title" content="${escapeHtml(title)}" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
  <meta name="twitter:title" content="${escapeHtml(title)}" />
  <meta name="twitter:description" content="${escapeHtml(description)}" />
  ${metaTags}
  <style>body{background:#fff;color:#020817}.dark body{background:#0a0a0a;color:#fafafa}</style>
  <script>try{var m=localStorage.getItem('theme');if(m==='dark'||(m==='system'&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}</script>
  <meta http-equiv="refresh" content="0;url=${escapeHtml(tapUrl)}" />
</head>
<body style="font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;">
  <p>${escapeHtml(openingText)} <a href="${escapeHtml(tapUrl)}" style="color:inherit;">${escapeHtml(continueText)}</a></p>
  <script>window.location.replace(${JSON.stringify(tapUrl).replace(/</g, '\\u003c')});</script>
</body>
</html>`
}

/**
 * Component C4 — Cross-Platform Open Graph Delivery (/p/[shortId]).
 * Serves User-Agent-aware OG meta tags without 301/302 redirect chains.
 * `?r=<token>` selects a P3 per-recipient variant.
 */
export async function GET(request: NextRequest, context: { params: { shortId: string } }) {
  const { shortId } = context.params
  if (!isValidShortId(shortId)) {
    return new NextResponse('Invalid share ID', { status: 400 })
  }

  const share = await getShareByShortId(shortId)
  if (!share) {
    return new NextResponse('Share not found', { status: 404 })
  }

  const recipientToken = request.nextUrl.searchParams.get('r')
  const variant = recipientToken ? await getShareVariant(share.id, recipientToken) : null

  const origin = (process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin).replace(/\/+$/, '')
  const query = variant ? `?r=${encodeURIComponent(variant.token)}` : ''
  const canonicalUrl = `${origin}/p/${shortId}${query}`
  const tapUrl = `${origin}/v/${shortId}${query}`
  // Texts follow the visitor's language (cookie / Accept-Language), so caches must vary on them
  const locale = getRequestLocale()
  const t = getServerT(locale)
  const pageText = {
    locale,
    openingText: t('share.og.opening'),
    continueText: t('share.og.continue'),
  }
  const headers = {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'public, max-age=300',
    vary: 'Accept-Language, Cookie',
  }

  // P9: expired / used-up previews reveal nothing about the content (no title or media)
  const unavailable = await getShareUnavailableReason(share)
  if (unavailable) {
    return new NextResponse(
      redirectPage({
        ...pageText,
        title: `${t('share.viewer.unavailableTitle')} — Movbe`,
        description:
          unavailable === 'expired'
            ? t('share.viewer.unavailableExpired')
            : t('share.viewer.unavailableViewLimit'),
        canonicalUrl,
        tapUrl,
        metaTags: '<meta property="og:type" content="website" />',
      }),
      { status: 200, headers: { ...headers, 'cache-control': 'no-store' } }
    )
  }

  const assets: ShareAssets = variant ? variant.assets : share.assets
  const audioUrl = variant ? variant.audioUrl : share.audioUrl

  const ua = request.headers.get('user-agent') || ''
  const isWhatsApp = /WhatsApp/i.test(ua)
  const isTelegramOrApple = /TelegramBot|iMessage|Applebot|Twitterbot/i.test(ua)

  // Select optimal <300KB asset per unfurler (P11 fallback chain)
  const chosenImage = isWhatsApp
    ? assets.gif || assets.jpgWaveform
    : isTelegramOrApple
      ? assets.webp || assets.jpgWaveform
      : assets.jpgWaveform || assets.gif || assets.webp

  const ogImage = toAbsoluteUrl(chosenImage, origin)
  const ogVideo = toAbsoluteUrl(assets.mp4, origin)
  const ogAudio = toAbsoluteUrl(audioUrl || undefined, origin)

  let description = share.description || t('share.viewer.defaultDescription')
  if (variant?.recipientLabel) {
    description = `${t('share.og.voiceMessageFor', { name: variant.recipientLabel })} ${description}`
  }
  // P10: popular shares get a more prominent card (never gates anything)
  const reshareCount = await getReshareCount(share).catch(() => 0)
  const headline = reshareHeadline(reshareCount, t)
  if (headline) {
    description = `${headline} · ${description}`
  }
  if (!share.options?.hideBranding) {
    description = `${description} · ${t('share.og.sentWithMovbe')}`
  }

  // Non-blocking preview_view tracking. The preview itself is always served (unfurlers
  // must never be blocked); only the event recording is rate limited per IP.
  checkRateLimit(RATE_LIMITS.previewViewIp, getClientIp(request))
    .then(rl =>
      rl.allowed
        ? recordShareEvent({
            shareId: share.id,
            eventType: 'preview_view',
            recipientToken: variant?.token ?? null,
            userAgent: ua || undefined,
          })
        : undefined
    )
    .catch(() => {})

  const metaTags = [
    '<meta property="og:type" content="video.other" />',
    ogImage ? `<meta property="og:image" content="${escapeHtml(ogImage)}" />` : '',
    '<meta property="og:image:width" content="600" />',
    '<meta property="og:image:height" content="600" />',
    ogVideo ? `<meta property="og:video" content="${escapeHtml(ogVideo)}" />` : '',
    ogVideo ? '<meta property="og:video:type" content="video/mp4" />' : '',
    ogAudio ? `<meta property="og:audio" content="${escapeHtml(ogAudio)}" />` : '',
    '<meta name="twitter:card" content="player" />',
    ogImage ? `<meta name="twitter:image" content="${escapeHtml(ogImage)}" />` : '',
    `<meta name="twitter:player" content="${escapeHtml(tapUrl)}" />`,
  ]
    .filter(Boolean)
    .join('\n  ')

  // Time-limited previews must not be cached past their expiry
  const cacheControl = share.expiresAt || share.maxViews ? 'no-store' : headers['cache-control']

  return new NextResponse(
    redirectPage({
      ...pageText,
      title: `${reshareCount >= 5 ? '🔥 ' : ''}${
        share.options?.hideBranding ? share.title : `${share.title} — Movbe`
      }`,
      description,
      canonicalUrl,
      tapUrl,
      metaTags,
    }),
    { status: 200, headers: { ...headers, 'cache-control': cacheControl } }
  )
}
