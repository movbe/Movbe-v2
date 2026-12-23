import { NextRequest, NextResponse } from 'next/server'

import { withBillingUser } from '@/lib/billing/http'
import { refreshUnconfirmedSubscriptions } from '@/lib/billing/service'
import { getCurrentSubscription, getTeamView, hasAccess, listPayments } from '@/lib/billing/store'
import { getUserShareQuotaStatus } from '@/lib/shares/shareStore'

export const runtime = 'nodejs'

/** The caller's effective plan, current subscription, team and payment history. */
export async function GET(request: NextRequest) {
  return withBillingUser(request, async user => {
    await refreshUnconfirmedSubscriptions(user.uid)
    const [plan, subscription, team, payments] = await Promise.all([
      getUserShareQuotaStatus(user.uid),
      getCurrentSubscription(user.uid),
      getTeamView(user.uid),
      listPayments(user.uid),
    ])
    return NextResponse.json({
      plan,
      subscription: subscription && { ...subscription, active: hasAccess(subscription) },
      team,
      payments,
      isTeamOwner: Boolean(team && team.ownerId === user.uid),
    })
  })
}
