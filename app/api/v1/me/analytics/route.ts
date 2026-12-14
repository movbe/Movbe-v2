import { NextRequest, NextResponse } from 'next/server'

import { withUser } from '@/lib/api/handler'
import { getChannelAnalytics } from '@/lib/videos/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const RANGES: Record<string, number> = { '24h': 1, '7d': 7, '30d': 30, '90d': 90, '1y': 365 }

/** Statistics of the caller's own videos. */
export async function GET(request: NextRequest) {
  return withUser(request, async user => {
    const days = RANGES[request.nextUrl.searchParams.get('range') ?? ''] ?? 7
    return NextResponse.json(await getChannelAnalytics(user.uid, days))
  })
}
