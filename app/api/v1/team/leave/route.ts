import { NextRequest, NextResponse } from 'next/server'

import { withBillingUser } from '@/lib/billing/http'
import { leaveTeam } from '@/lib/billing/store'

export const runtime = 'nodejs'

export async function POST(request: NextRequest) {
  return withBillingUser(
    request,
    async user => {
      await leaveTeam(user.uid)
      return NextResponse.json({ ok: true })
    },
    { write: true }
  )
}
