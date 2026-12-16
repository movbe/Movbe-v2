import { NextRequest, NextResponse } from 'next/server'

import { getMyAccount } from '@/lib/account/profile'
import { ApiError, handleErrors, readJson, withUser } from '@/lib/api/handler'
import { getRequestUser } from '@/lib/auth/requestUser'
import { getServerT } from '@/lib/i18n/server'
import { assertUploaded } from '@/lib/storage/uploads'
import { checkRateLimit, getClientIp, RATE_LIMITS } from '@/lib/utils/apiRateLimit'
import { createVideo, listChannelVideos, listPublicVideos, searchVideos } from '@/lib/videos/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Public feed, `?uploader=` for one channel, `?q=` to search. */
export async function GET(request: NextRequest) {
  return handleErrors(async () => {
    const t = getServerT()
    const rl = await checkRateLimit(RATE_LIMITS.videoReadIp, getClientIp(request))
    if (!rl.allowed) throw new ApiError(t('feed.api.tooManyRequests'), 429)

    const params = request.nextUrl.searchParams
    const limit = Math.min(Math.max(Number(params.get('limit')) || 24, 1), 50)
    const uploader = params.get('uploader')
    const search = params.get('q')?.trim().slice(0, 100)

    if (uploader) {
      const viewer = await getRequestUser(request)
      return NextResponse.json({ videos: await listChannelVideos(uploader, viewer?.uid ?? null) })
    }
    return NextResponse.json({
      videos: search ? await searchVideos(search, limit) : await listPublicVideos(limit),
    })
  })
}

/** Publishes a video whose file was already uploaded with a link from /api/v1/uploads. */
export async function POST(request: NextRequest) {
  return withUser(
    request,
    async user => {
      const { profile } = await getMyAccount(user)
      if (!profile.ageVerified) {
        throw new ApiError(getServerT()('feed.api.verifyAgeToUpload'), 403)
      }
      const body = await readJson(request)
      const videoUrl = await assertUploaded(user.uid, 'video', body.videoUrl)
      const thumbnailUrl = body.thumbnailUrl
        ? await assertUploaded(user.uid, 'thumbnail', body.thumbnailUrl)
        : ''
      const id = await createVideo(user.uid, {
        title: body.title,
        description: body.description,
        category: body.category,
        duration: body.duration,
        videoUrl,
        thumbnailUrl,
      })
      return NextResponse.json({ id }, { status: 201 })
    },
    RATE_LIMITS.videoCreateUser
  )
}
