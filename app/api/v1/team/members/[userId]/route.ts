import { NextRequest, NextResponse } from 'next/server'

import { withBillingUser } from '@/lib/billing/http'
import { BillingError, removeTeamMember } from '@/lib/billing/store'

export const runtime = 'nodejs'

/** Owner removes a teammate, freeing their seat. */
export async function DELETE(request: NextRequest, context: { params: { userId: string } }) {
  return withBillingUser(
    request,
    async user => {
      const memberId = decodeURIComponent(context.params.userId)
      if (!/^[\w-]{1,128}$/.test(memberId)) throw new BillingError('billing.errors.invalidMember')
      await removeTeamMember(user.uid, memberId)
      return NextResponse.json({ ok: true })
    },
    { write: true }
  )
}
