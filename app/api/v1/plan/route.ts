import { NextRequest, NextResponse } from 'next/server'

import { getRequestUser } from '@/lib/auth/requestUser'
import { getServerT } from '@/lib/i18n/server'
import { getUserShareQuotaStatus, isLocalStoreMode } from '@/lib/shares/shareStore'

export const runtime = 'nodejs'

/** The caller's plan, monthly usage and feature flags (drives which share options the UI shows). */
export async function GET(request: NextRequest) {
  const authUser = await getRequestUser(request)
  if (!authUser && !isLocalStoreMode()) {
    return NextResponse.json(
      { error: getServerT(request)('billing.errors.signIn') },
      { status: 401 }
    )
  }
  return NextResponse.json({ plan: await getUserShareQuotaStatus(authUser?.uid) })
}
