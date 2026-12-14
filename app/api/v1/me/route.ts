import { NextRequest, NextResponse } from 'next/server'

import { getMyAccount, updateMyAccount } from '@/lib/account/profile'
import { readJson, withUser } from '@/lib/api/handler'
import { RATE_LIMITS } from '@/lib/utils/apiRateLimit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** The signed-in user's private profile and settings (created on first use). */
export async function GET(request: NextRequest) {
  return withUser(request, async user => NextResponse.json(await getMyAccount(user)))
}

export async function PATCH(request: NextRequest) {
  return withUser(
    request,
    async user => NextResponse.json(await updateMyAccount(user, await readJson(request))),
    RATE_LIMITS.accountUser
  )
}
