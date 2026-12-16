import { NextRequest, NextResponse } from 'next/server'

import { getMyAccount } from '@/lib/account/profile'
import { ApiError, handleErrors, readJson, withUser } from '@/lib/api/handler'
import { getRequestUser } from '@/lib/auth/requestUser'
import { getServerT } from '@/lib/i18n/server'
import { RATE_LIMITS } from '@/lib/utils/apiRateLimit'
import { addComment, listComments, requireVideo } from '@/lib/videos/store'

export const runtime = 'nodejs'

export async function GET(request: NextRequest, context: { params: { id: string } }) {
  return handleErrors(async () => {
    const viewer = await getRequestUser(request)
    const video = await requireVideo(context.params.id, viewer?.uid ?? null)
    return NextResponse.json({ comments: await listComments(video.id) })
  })
}

export async function POST(request: NextRequest, context: { params: { id: string } }) {
  return withUser(
    request,
    async user => {
      const body = await readJson(request)
      const text = typeof body.text === 'string' ? body.text.trim() : ''
      if (!text || text.length > 2000) {
        throw new ApiError(getServerT()('feed.api.commentLength'))
      }
      const video = await requireVideo(context.params.id, user.uid)
      await getMyAccount(user)
      return NextResponse.json(
        { comment: await addComment(video.id, user.uid, text) },
        { status: 201 }
      )
    },
    RATE_LIMITS.commentUser
  )
}
