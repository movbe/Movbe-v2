import { NextRequest, NextResponse } from 'next/server'

import { withBillingUser } from '@/lib/billing/http'
import { BillingError, revokeTeamInvite } from '@/lib/billing/store'

export const runtime = 'nodejs'

export async function DELETE(request: NextRequest, context: { params: { id: string } }) {
  return withBillingUser(
    request,
    async user => {
      if (!/^[0-9a-f-]{36}$/i.test(context.params.id))
        throw new BillingError('billing.errors.invalidInvite')
      await revokeTeamInvite(user.uid, context.params.id)
      return NextResponse.json({ ok: true })
    },
    { write: true }
  )
}
