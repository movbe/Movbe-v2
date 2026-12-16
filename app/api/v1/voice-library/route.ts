import crypto from 'crypto'
import { NextRequest, NextResponse } from 'next/server'

import { getRequestUser } from '@/lib/auth/requestUser'
import { getServerT } from '@/lib/i18n/server'
import {
  ensureProfile,
  getUserShareQuotaStatus,
  isLocalStoreMode,
  listAudioTemplates,
  saveAudioTemplate,
} from '@/lib/shares/shareStore'
import { MAX_AUDIO_UPLOAD_BYTES } from '@/lib/shares/validation'
import { uploadPreviewAsset } from '@/lib/storage/r2'
import {
  checkRateLimit,
  getClientIp,
  RATE_LIMITS,
  rateLimitHeaders,
} from '@/lib/utils/apiRateLimit'

export const runtime = 'nodejs'

export async function GET(request: NextRequest) {
  const authUser = await getRequestUser(request)
  if (!authUser && !isLocalStoreMode()) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const templates = await listAudioTemplates(authUser?.uid)
  return NextResponse.json({ templates })
}

export async function POST(request: NextRequest) {
  const t = getServerT()
  try {
    const authUser = await getRequestUser(request)
    if (!authUser && !isLocalStoreMode()) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    const rl = await checkRateLimit(
      RATE_LIMITS.voiceLibraryWrite,
      authUser?.uid ?? `ip:${getClientIp(request)}`
    )
    if (!rl.allowed) {
      return NextResponse.json(
        { error: t('share.api.tooManyRequests') },
        { status: 429, headers: rateLimitHeaders(rl) }
      )
    }
    if (authUser) {
      await ensureProfile(authUser)
    }
    const quota = await getUserShareQuotaStatus(authUser?.uid)
    if (!quota.features.voiceLibraryEnabled) {
      return NextResponse.json(
        { error: t('share.api.voiceLibraryPlan'), code: 'plan_feature' },
        { status: 403 }
      )
    }

    const formData = await request.formData()
    const title = String(formData.get('title') || '')
      .trim()
      .slice(0, 120)
    const durationSec = Number(formData.get('durationSec') || 5)
    const transcript = formData.get('transcript')
      ? String(formData.get('transcript')).slice(0, 1000)
      : null
    const audioFile = formData.get('audio')

    if (!title || !(audioFile instanceof File) || audioFile.size === 0) {
      return NextResponse.json({ error: t('share.api.templateRequired') }, { status: 400 })
    }

    if (audioFile.size > MAX_AUDIO_UPLOAD_BYTES) {
      return NextResponse.json({ error: t('share.api.audioTooLarge') }, { status: 413 })
    }

    const id = crypto.randomUUID()
    const buf = Buffer.from(await audioFile.arrayBuffer())
    const audioUrl = await uploadPreviewAsset(
      `voice-library/${id}.webm`,
      buf,
      audioFile.type || 'audio/webm'
    )

    const saved = await saveAudioTemplate({
      id,
      userId: authUser?.uid ?? 'local-dev-user',
      title,
      audioUrl,
      durationSec,
      transcript,
    })

    return NextResponse.json({ template: saved })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : t('share.api.saveTemplateFailed') },
      { status: 500 }
    )
  }
}
