import { NextRequest, NextResponse } from 'next/server'

import { withBillingUser } from '@/lib/billing/http'
import { acceptTeamInvite, BillingError } from '@/lib/billing/store'

export const runtime = 'nodejs'

export async function POST(request: NextRequest) {
  return withBillingUser(
    request,
    async user => {
      const body = (await request.json().catch(() => ({}))) as { token?: unknown }
      if (typeof body.token !== 'string' || !/^[\w-]{10,64}$/.test(body.token)) {
        throw new BillingError('billing.errors.invalidInvite')
      }
      const result = await acceptTeamInvite(user.uid, body.token)
      return NextResponse.json({ ok: true, teamId: result.teamId })
    },
    { write: true }
  )
}
