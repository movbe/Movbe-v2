import { NextRequest, NextResponse } from 'next/server'

import { appBaseUrl, withBillingUser } from '@/lib/billing/http'
import { createTeamInvite } from '@/lib/billing/store'

export const runtime = 'nodejs'

/** Owner creates a one-time invite link; it reserves one Business seat until used or revoked. */
export async function POST(request: NextRequest) {
  return withBillingUser(
    request,
    async user => {
      const body = (await request.json().catch(() => ({}))) as { label?: unknown }
      const label = typeof body.label === 'string' ? body.label.trim() : ''
      const invite = await createTeamInvite(user.uid, label)
      return NextResponse.json({
        invite,
        joinUrl: `${appBaseUrl(request)}/team/join?token=${encodeURIComponent(invite.token)}`,
      })
    },
    { write: true }
  )
}
