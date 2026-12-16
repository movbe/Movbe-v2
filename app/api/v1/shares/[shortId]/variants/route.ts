import crypto from 'crypto'
import { nanoid } from 'nanoid'
import { NextRequest, NextResponse } from 'next/server'

import { getRequestUser, type VerifiedUser } from '@/lib/auth/requestUser'
import { getServerT } from '@/lib/i18n/server'
import { audioExtFromMime, buildPreviewAssets } from '@/lib/shares/assetPipeline'
import { fetchVideoOEmbed } from '@/lib/shares/oembed'
import { MAX_RECIPIENT_VARIANTS } from '@/lib/shares/quotas'
import {
  createShareVariant,
  getShareByShortId,
  getUserShareQuotaStatus,
  isLocalStoreMode,
  isShareExpired,
  listShareVariants,
  type ShareRecord,
} from '@/lib/shares/shareStore'
import { isValidShortId, MAX_AUDIO_UPLOAD_BYTES } from '@/lib/shares/validation'
import {
  checkRateLimit,
  getClientIp,
  RATE_LIMITS,
  rateLimitHeaders,
} from '@/lib/utils/apiRateLimit'

export const runtime = 'nodejs'
export const maxDuration = 60

type OwnerCheck =
  | { ok: true; share: ShareRecord; user: VerifiedUser | null }
  | { ok: false; response: NextResponse }

/** Loads the share and verifies the caller owns it (local dev mode skips auth). */
async function loadOwnedShare(request: NextRequest, shortId: string): Promise<OwnerCheck> {
  if (!isValidShortId(shortId)) {
    return { ok: false, response: NextResponse.json({ error: 'Invalid shortId' }, { status: 400 }) }
  }
  const user = await getRequestUser(request)
  if (!user && !isLocalStoreMode()) {
    return { ok: false, response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  }
  const share = await getShareByShortId(shortId)
  // Same 404 for "missing" and "not yours", so share ids can't be probed
  if (!share || (user ? share.sharerId !== user.uid : Boolean(share.sharerId))) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Share not found' }, { status: 404 }),
    }
  }
  return { ok: true, share, user }
}

function appBase(request: NextRequest): string {
  return (process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin).replace(/\/+$/, '')
}

export async function GET(request: NextRequest, context: { params: { shortId: string } }) {
  const owned = await loadOwnedShare(request, context.params.shortId)
  if (!owned.ok) return owned.response

  const base = appBase(request)
  const variants = await listShareVariants(owned.share.id)
  return NextResponse.json({
    variants: variants.map(v => ({
      token: v.token,
      recipientLabel: v.recipientLabel,
      audioDurationSec: v.audioDurationSec,
      opens: v.opens,
      previewViews: v.previewViews,
      createdAt: v.createdAt,
      shareUrl: `${base}/p/${owned.share.shortId}?r=${v.token}`,
    })),
  })
}

/** P3: adds a per-recipient version of a share with its own voice note. */
export async function POST(request: NextRequest, context: { params: { shortId: string } }) {
  const t = getServerT()
  try {
    const owned = await loadOwnedShare(request, context.params.shortId)
    if (!owned.ok) return owned.response
    const { share, user } = owned

    const rl = await checkRateLimit(
      RATE_LIMITS.shareCreateUser,
      user?.uid ?? `ip:${getClientIp(request)}`
    )
    if (!rl.allowed) {
      return NextResponse.json(
        { error: t('share.api.tooManyRequests') },
        { status: 429, headers: rateLimitHeaders(rl) }
      )
    }

    const quota = await getUserShareQuotaStatus(user?.uid)
    if (!quota.features.perRecipientEnabled) {
      return NextResponse.json(
        {
          error: t('share.api.recipientsPlan'),
          code: 'plan_feature',
        },
        { status: 403 }
      )
    }
    if (isShareExpired(share)) {
      return NextResponse.json({ error: t('share.api.previewExpired') }, { status: 410 })
    }

    const existing = await listShareVariants(share.id)
    if (existing.length >= MAX_RECIPIENT_VARIANTS) {
      return NextResponse.json(
        { error: t('share.api.maxRecipients', { max: MAX_RECIPIENT_VARIANTS }) },
        { status: 400 }
      )
    }

    const formData = await request.formData()
    const recipientLabel = String(formData.get('recipientLabel') || '')
      .trim()
      .slice(0, 80)
    const audioDurationSec = Number(formData.get('audioDurationSec') || 8)
    const audioFile = formData.get('audio')

    if (!recipientLabel) {
      return NextResponse.json({ error: t('share.api.recipientRequired') }, { status: 400 })
    }
    if (!(audioFile instanceof File) || audioFile.size === 0) {
      return NextResponse.json({ error: t('share.api.voiceNoteRequired') }, { status: 400 })
    }
    if (audioFile.size > MAX_AUDIO_UPLOAD_BYTES) {
      return NextResponse.json({ error: t('share.api.audioTooLarge') }, { status: 413 })
    }

    const audioBuffer = Buffer.from(await audioFile.arrayBuffer())
    const audioExt = audioExtFromMime(audioFile.type)
    const durationSec = Number.isFinite(audioDurationSec)
      ? Math.min(Math.max(audioDurationSec, 1), quota.maxAudioSeconds)
      : 8

    // Same visual base as the original share: real fragment for Movbe videos, else thumbnail
    const oembed = await fetchVideoOEmbed(share.originalUrl)
    const token = nanoid(10)
    const built = await buildPreviewAssets({
      keyPrefix: `${share.shortId}-r`,
      thumbnailUrl: share.sourceThumbnailUrl ?? oembed.thumbnailUrl,
      sourceVideo: oembed.sourceVideoUrl
        ? { url: oembed.sourceVideoUrl, start: share.segmentStart, end: share.segmentEnd }
        : null,
      audioBuffer,
      audioExt,
      durationSec,
      maxAudioSeconds: quota.maxAudioSeconds,
      // Like the main share: a video file can't expire, so private previews stay link-only (P9)
      shareVideo: !share.expiresAt && !share.maxViews,
    })

    const variant = await createShareVariant({
      id: crypto.randomUUID(),
      shareId: share.id,
      token,
      recipientLabel,
      audioUrl: built.audioUrl,
      audioDurationSec: durationSec,
      transcript: built.transcript,
      assets: built.assets,
    })

    return NextResponse.json({
      token: variant.token,
      recipientLabel: variant.recipientLabel,
      shareUrl: `${appBase(request)}/p/${share.shortId}?r=${variant.token}`,
      usedSourceClip: built.usedSourceClip,
    })
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('Error creating recipient variant:', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : t('share.api.createVariantFailed') },
      { status: 500 }
    )
  }
}
