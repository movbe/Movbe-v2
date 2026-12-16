import { NextRequest, NextResponse } from 'next/server'

import { getMyAccount } from '@/lib/account/profile'
import { ApiError, readJson, withUser } from '@/lib/api/handler'
import { getServerT } from '@/lib/i18n/server'
import { RATE_LIMITS } from '@/lib/utils/apiRateLimit'
import { getInteraction, requireVideo, setRating, setReaction } from '@/lib/videos/store'

export const runtime = 'nodejs'

/** The caller's own like/dislike and rating of a video. */
export async function GET(request: NextRequest, context: { params: { id: string } }) {
  return withUser(request, async user => {
    const video = await requireVideo(context.params.id, user.uid)
    return NextResponse.json(await getInteraction(video.id, user.uid))
  })
}

/** Body: `isLike` (true, false, or null to remove) and/or `rating` (1-5). */
export async function PUT(request: NextRequest, context: { params: { id: string } }) {
  return withUser(
    request,
    async user => {
      const t = getServerT()
      const { isLike, rating } = await readJson(request)
      const video = await requireVideo(context.params.id, user.uid)
      if (isLike !== undefined && isLike !== null && typeof isLike !== 'boolean') {
        throw new ApiError(t('feed.api.invalidReaction'))
      }
      if (rating !== undefined && ![1, 2, 3, 4, 5].includes(rating as number)) {
        throw new ApiError(t('feed.api.invalidRating'))
      }
      await getMyAccount(user)
      if (isLike !== undefined) await setReaction(video.id, user.uid, isLike as boolean | null)
      if (rating !== undefined) await setRating(video.id, user.uid, rating as number)
      return NextResponse.json(await getInteraction(video.id, user.uid))
    },
    RATE_LIMITS.interactionUser
  )
}
