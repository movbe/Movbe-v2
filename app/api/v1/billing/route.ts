import { NextRequest, NextResponse } from 'next/server'

import { withBillingUser } from '@/lib/billing/http'
import { refreshUnconfirmedSubscriptions } from '@/lib/billing/service'
import { getCurrentSubscription, getTeamView, hasAccess } from '@/lib/billing/store'
import { getUserShareQuotaStatus } from '@/lib/shares/shareStore'

export const runtime = 'nodejs'

/** The caller's effective plan, current subscription and team. */
export async function GET(request: NextRequest) {
  return withBillingUser(request, async user => {
    await refreshUnconfirmedSubscriptions(user.uid)
    const [plan, subscription, team] = await Promise.all([
      getUserShareQuotaStatus(user.uid),
      getCurrentSubscription(user.uid),
      getTeamView(user.uid),
    ])
    return NextResponse.json({
      plan,
      subscription: subscription && { ...subscription, active: hasAccess(subscription) },
      team,
      isTeamOwner: Boolean(team && team.ownerId === user.uid),
    })
  })
}
