import { NextRequest, NextResponse } from 'next/server'

import { getMyAccount } from '@/lib/account/profile'
import { ApiError, withUser } from '@/lib/api/handler'
import { RATE_LIMITS } from '@/lib/utils/apiRateLimit'
import { getChannel, setFollowing } from '@/lib/videos/store'

export const runtime = 'nodejs'

type Context = { params: { id: string } }

function follow(request: NextRequest, channelId: string, following: boolean) {
  return withUser(
    request,
    async user => {
      if (!(await getChannel(channelId, null))) throw ApiError.of('account.api.userNotFound', 404)
      await getMyAccount(user)
      await setFollowing(channelId, user.uid, following)
      return NextResponse.json({ isSubscribed: following })
    },
    RATE_LIMITS.interactionUser
  )
}

export async function PUT(request: NextRequest, context: Context) {
  return follow(request, context.params.id, true)
}

export async function DELETE(request: NextRequest, context: Context) {
  return follow(request, context.params.id, false)
}
