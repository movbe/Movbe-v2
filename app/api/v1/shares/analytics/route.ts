import { NextRequest, NextResponse } from 'next/server'

import { getRequestUser } from '@/lib/auth/verifyFirebaseToken'
import {
  getShareAnalytics,
  getUserShareQuotaStatus,
  isLocalStoreMode,
} from '@/lib/shares/shareStore'

export const runtime = 'nodejs'

export async function GET(request: NextRequest) {
  const authUser = await getRequestUser(request)
  if (!authUser && !isLocalStoreMode()) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const [analytics, quota] = await Promise.all([
    getShareAnalytics(authUser?.uid),
    getUserShareQuotaStatus(authUser?.uid),
  ])

  return NextResponse.json({ analytics, quota })
}
