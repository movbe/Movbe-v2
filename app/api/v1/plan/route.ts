import { NextRequest, NextResponse } from 'next/server'

import { getRequestUser } from '@/lib/auth/verifyFirebaseToken'
import { getUserShareQuotaStatus, isLocalStoreMode } from '@/lib/shares/shareStore'

export const runtime = 'nodejs'

/** The caller's plan, monthly usage and feature flags (drives which share options the UI shows). */
export async function GET(request: NextRequest) {
  const authUser = await getRequestUser(request)
  if (!authUser && !isLocalStoreMode()) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  return NextResponse.json({ plan: await getUserShareQuotaStatus(authUser?.uid) })
}
