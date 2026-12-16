import { NextRequest, NextResponse } from 'next/server'

import { ApiError, handleErrors } from '@/lib/api/handler'
import { getRequestUser } from '@/lib/auth/requestUser'
import { getChannel } from '@/lib/videos/store'

export const runtime = 'nodejs'

/** Public profile, follower count, and whether the caller follows it. */
export async function GET(request: NextRequest, context: { params: { id: string } }) {
  return handleErrors(async () => {
    const viewer = await getRequestUser(request)
    const channel = await getChannel(context.params.id, viewer?.uid ?? null)
    if (!channel) throw ApiError.of('account.api.userNotFound', 404)
    return NextResponse.json(channel)
  })
}
