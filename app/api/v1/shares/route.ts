import crypto from 'crypto'
import { nanoid } from 'nanoid'
import { NextRequest, NextResponse } from 'next/server'

import { getRequestUser } from '@/lib/auth/verifyFirebaseToken'
import { audioExtFromMime, buildPreviewAssets } from '@/lib/shares/assetPipeline'
import { fetchVideoOEmbed } from '@/lib/shares/oembed'
import { MAX_EXPIRY_HOURS, MAX_VIEW_LIMIT, parseShareToneChoice } from '@/lib/shares/quotas'
import {
  createShareRecord,
  ensureProfile,
  getShareById,
  getUserShareQuotaStatus,
  isLocalStoreMode,
  userOwnsTemplateAudio,
} from '@/lib/shares/shareStore'
import { classifyShareTone } from '@/lib/shares/toneClassifier'
import {
  isAllowedExistingAudioUrl,
  MAX_AUDIO_UPLOAD_BYTES,
  parseSafeHttpUrl,
} from '@/lib/shares/validation'
import {
  checkRateLimit,
  getClientIp,
  RATE_LIMITS,
  rateLimitHeaders,
} from '@/lib/utils/apiRateLimit'

export const runtime = 'nodejs'
// ffmpeg composition (incl. fetching the source fragment) + Whisper can exceed the default timeout
export const maxDuration = 60

const TONE_DEFAULT_DESCRIPTIONS = {
  profesional: 'Te comparto este video con una nota de voz con el contexto.',
  casual: 'Escucha mi nota de voz antes de abrir el video.',
  familiar: '¡Mira esto! Te dejé una nota de voz 💛',
} as const

function planError(message: string) {
  return NextResponse.json({ error: message, code: 'plan_feature' }, { status: 403 })
}

function optionalPositiveNumber(value: FormDataEntryValue | null): number | null {
  if (value === null || String(value).trim() === '') return null
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? n : NaN
}

export async function POST(request: NextRequest) {
  try {
    const authUser = await getRequestUser(request)
    if (!authUser && !isLocalStoreMode()) {
      return NextResponse.json(
        { error: 'Inicia sesión para crear un preview con voz.' },
        { status: 401 }
      )
    }

    // Rate limit before reading the body: each share costs storage + ffmpeg + Whisper
    const limiterId = authUser?.uid ?? `ip:${getClientIp(request)}`
    for (const rule of [RATE_LIMITS.shareCreateUser, RATE_LIMITS.shareCreateUserHourly]) {
      const rl = await checkRateLimit(rule, limiterId)
      if (!rl.allowed) {
        return NextResponse.json(
          { error: 'Demasiadas solicitudes. Intenta de nuevo en un momento.' },
          { status: 429, headers: rateLimitHeaders(rl) }
        )
      }
    }

    if (authUser) {
      await ensureProfile(authUser)
    }
    const quota = await getUserShareQuotaStatus(authUser?.uid)
    if (!quota.canCreateShare) {
      return NextResponse.json(
        {
          error: `Límite mensual alcanzado (${quota.usedThisMonth}/${quota.monthlyLimit}) para el plan ${quota.planTier}.`,
        },
        { status: 429 }
      )
    }

    const formData = await request.formData()
    const originalUrl = String(formData.get('originalUrl') || '').trim()
    const segmentStart = Number(formData.get('segmentStart') || 0)
    const segmentEnd = Number(formData.get('segmentEnd') || 8)
    const customTitle = String(formData.get('title') || '')
      .trim()
      .slice(0, 200)
    const description = String(formData.get('description') || '')
      .trim()
      .slice(0, 500)
    const audioDurationSec = Number(formData.get('audioDurationSec') || 8)
    const ctaLabel = String(formData.get('ctaLabel') || '')
      .trim()
      .slice(0, 60)
    const ctaUrl = String(formData.get('ctaUrl') || '').trim()
    const toneChoice = parseShareToneChoice(formData.get('tone'))
    const expiresInHours = optionalPositiveNumber(formData.get('expiresInHours'))
    const maxViews = optionalPositiveNumber(formData.get('maxViews'))
    const parentShareId = formData.get('parentShareId')
      ? String(formData.get('parentShareId'))
      : null

    const audioFile = formData.get('audio')
    const existingAudioUrl = formData.get('existingAudioUrl')
      ? String(formData.get('existingAudioUrl'))
      : null

    if (!originalUrl || !parseSafeHttpUrl(originalUrl)) {
      return NextResponse.json({ error: 'Valid http(s) originalUrl is required' }, { status: 400 })
    }

    if (ctaUrl && !parseSafeHttpUrl(ctaUrl)) {
      return NextResponse.json({ error: 'Invalid http(s) ctaUrl' }, { status: 400 })
    }
    if ((ctaLabel || ctaUrl) && !quota.features.verticalCtaEnabled) {
      return planError('Los botones CTA están disponibles en el plan Business.')
    }

    // P9: expiring / view-limited previews
    if (Number.isNaN(expiresInHours) || (expiresInHours && expiresInHours > MAX_EXPIRY_HOURS)) {
      return NextResponse.json(
        { error: `expiresInHours must be between 1 and ${MAX_EXPIRY_HOURS}` },
        { status: 400 }
      )
    }
    if (
      Number.isNaN(maxViews) ||
      (maxViews && (!Number.isInteger(maxViews) || maxViews > MAX_VIEW_LIMIT))
    ) {
      return NextResponse.json(
        { error: `maxViews must be an integer between 1 and ${MAX_VIEW_LIMIT}` },
        { status: 400 }
      )
    }
    if ((expiresInHours || maxViews) && !quota.features.expiringPreviewsEnabled) {
      return planError('Los previews con expiración están disponibles en el plan Enterprise.')
    }

    const safeSegmentStart = Number.isFinite(segmentStart) ? Math.max(0, segmentStart) : 0
    const safeSegmentEnd = Number.isFinite(segmentEnd)
      ? Math.max(safeSegmentStart + 1, segmentEnd)
      : safeSegmentStart + 8
    const safeDurationSec = Number.isFinite(audioDurationSec)
      ? Math.min(Math.max(audioDurationSec, 1), 30)
      : 8

    let audioBuffer: Buffer | null = null
    let audioExt = 'webm'

    if (audioFile instanceof File && audioFile.size > 0) {
      if (audioFile.size > MAX_AUDIO_UPLOAD_BYTES) {
        return NextResponse.json({ error: 'Audio file exceeds 5 MB limit' }, { status: 413 })
      }
      audioBuffer = Buffer.from(await audioFile.arrayBuffer())
      audioExt = audioExtFromMime(audioFile.type)
    } else if (existingAudioUrl) {
      if (!quota.features.voiceLibraryEnabled) {
        return planError('La Voice Library está disponible desde el plan Pro.')
      }
      if (!isAllowedExistingAudioUrl(existingAudioUrl)) {
        return NextResponse.json({ error: 'Invalid existingAudioUrl' }, { status: 400 })
      }
      if (authUser && !(await userOwnsTemplateAudio(authUser.uid, existingAudioUrl))) {
        return NextResponse.json(
          { error: 'existingAudioUrl must be one of your Voice Library templates' },
          { status: 403 }
        )
      }
      const origin = request.nextUrl.origin
      const fetchUrl = existingAudioUrl.startsWith('/')
        ? `${origin}${existingAudioUrl}`
        : existingAudioUrl
      const res = await fetch(fetchUrl, { signal: AbortSignal.timeout(5000) })
      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer())
        if (buf.length > MAX_AUDIO_UPLOAD_BYTES) {
          return NextResponse.json({ error: 'Audio file exceeds 5 MB limit' }, { status: 413 })
        }
        audioBuffer = buf
      }
    }

    if (!audioBuffer) {
      return NextResponse.json(
        { error: 'Audio commentary file or existingAudioUrl is required' },
        { status: 400 }
      )
    }

    const clampedDurationSec = Math.min(safeDurationSec, quota.maxAudioSeconds)

    const shortId = nanoid(8)
    const id = crypto.randomUUID()

    const oembed = await fetchVideoOEmbed(originalUrl)
    const title = customTitle || oembed.title || 'Video compartido con Movbe'

    // C2: keep the fragment within the video and within the 3–15 s preview window
    const videoDuration = oembed.duration && oembed.duration > 0 ? oembed.duration : null
    const fragmentStart = videoDuration
      ? Math.min(safeSegmentStart, Math.max(0, videoDuration - 1))
      : safeSegmentStart
    let fragmentEnd = Math.min(safeSegmentEnd, fragmentStart + 15)
    if (videoDuration) fragmentEnd = Math.min(fragmentEnd, videoDuration)
    fragmentEnd = Math.max(fragmentEnd, fragmentStart + 1)

    // C6 / P6: only chain to an existing share of the same video
    let validParentShareId: string | null = null
    if (parentShareId) {
      const parent = await getShareById(parentShareId)
      if (parent && parent.originalUrl === originalUrl) {
        validParentShareId = parent.id
      }
    }

    const built = await buildPreviewAssets({
      keyPrefix: shortId,
      thumbnailUrl: oembed.thumbnailUrl,
      // Real fragment only for public Movbe-hosted videos; third-party bytes are never fetched
      sourceVideo: oembed.sourceVideoUrl
        ? { url: oembed.sourceVideoUrl, start: fragmentStart, end: fragmentEnd }
        : null,
      audioBuffer,
      audioExt,
      durationSec: clampedDurationSec,
      maxAudioSeconds: quota.maxAudioSeconds,
      // A video file sent into a chat can't expire, so private previews stay link-only (P9)
      shareVideo: !expiresInHours && !maxViews,
    })

    const tone =
      toneChoice === 'auto'
        ? classifyShareTone({ transcript: built.transcript, title, description })
        : toneChoice

    const record = await createShareRecord({
      id,
      shortId,
      sharerId: authUser?.uid ?? null,
      parentShareId: validParentShareId,
      originalUrl,
      title,
      description: description || TONE_DEFAULT_DESCRIPTIONS[tone],
      sourceThumbnailUrl: oembed.thumbnailUrl,
      segmentStart: fragmentStart,
      segmentEnd: fragmentEnd,
      audioUrl: built.audioUrl,
      audioDurationSec: clampedDurationSec,
      transcript: built.transcript,
      assets: built.assets,
      options: {
        ...(ctaLabel ? { ctaLabel } : {}),
        ...(ctaUrl ? { ctaUrl } : {}),
        tone,
        ...(toneChoice === 'auto' ? { toneAuto: true } : {}),
        hideBranding: quota.features.hideBranding,
      },
      expiresAt: expiresInHours
        ? new Date(Date.now() + expiresInHours * 3600 * 1000).toISOString()
        : null,
      maxViews: maxViews || null,
      status: 'ready',
    })

    const appBase = (process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin).replace(/\/+$/, '')

    return NextResponse.json({
      id: record.id,
      shortId: record.shortId,
      shareUrl: `${appBase}/p/${record.shortId}`,
      tapUrl: `${appBase}/v/${record.shortId}`,
      assets: record.assets,
      sizes: built.sizes,
      usedSourceClip: built.usedSourceClip,
      usedFfmpeg: built.usedFfmpeg,
      tone,
      expiresAt: record.expiresAt,
      maxViews: record.maxViews,
    })
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('Error creating Movbe share:', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create share' },
      { status: 500 }
    )
  }
}
