import { NextRequest, NextResponse } from 'next/server'

import { getMyAccount } from '@/lib/account/profile'
import { handleErrors } from '@/lib/api/handler'
import { getRequestUser } from '@/lib/auth/requestUser'
import { checkRateLimit, getClientIp, RATE_LIMITS } from '@/lib/utils/apiRateLimit'
import { recordView, requireVideo } from '@/lib/videos/store'

export const runtime = 'nodejs'

/** Counts a view, from signed-in or guest viewers, once per person every half hour. */
export async function POST(request: NextRequest, context: { params: { id: string } }) {
  return handleErrors(async () => {
    const ip = getClientIp(request)
    const burst = await checkRateLimit(RATE_LIMITS.videoViewIp, ip)
    if (!burst.allowed) return NextResponse.json({ counted: false })

    const viewer = await getRequestUser(request)
    const video = await requireVideo(context.params.id, viewer?.uid ?? null)
    const who = viewer?.uid ?? `ip:${ip}`
    const once = await checkRateLimit(RATE_LIMITS.videoViewOnce, `${video.id}:${who}`)
    if (!once.allowed) return NextResponse.json({ counted: false })

    if (viewer) await getMyAccount(viewer) // The view references their profile
    await recordView(video.id, viewer?.uid ?? null)
    return NextResponse.json({ counted: true })
  })
}
