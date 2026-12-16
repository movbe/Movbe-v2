import { NextRequest, NextResponse } from 'next/server'

import { deleteAccountData } from '@/lib/account/deleteAccountData'
import { getServerT } from '@/lib/i18n/server'
import { getRequestUser } from '@/lib/auth/requestUser'
import { checkRateLimit, RATE_LIMITS, rateLimitHeaders } from '@/lib/utils/apiRateLimit'

export const runtime = 'nodejs'
export const maxDuration = 60

/** A stolen session must not be enough to erase an account: the sign-in has to be recent. */
const MAX_AUTH_AGE_SECONDS = 10 * 60

/** Stops the caller's subscription and deletes their data, files and sign-in. */
export async function DELETE(request: NextRequest) {
  const t = getServerT()
  const user = await getRequestUser(request)
  if (!user) {
    return NextResponse.json({ error: t('account.api.signInRequired') }, { status: 401 })
  }
  if (!user.authTime || Date.now() / 1000 - user.authTime > MAX_AUTH_AGE_SECONDS) {
    return NextResponse.json(
      { error: t('account.api.recentLoginRequired'), code: 'recent_login' },
      { status: 403 }
    )
  }
  const rl = await checkRateLimit(RATE_LIMITS.accountDelete, user.uid)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: t('account.api.tooManyRequests') },
      { status: 429, headers: rateLimitHeaders(rl) }
    )
  }
  try {
    await deleteAccountData(user)
    return NextResponse.json({ ok: true })
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[movbe] Account deletion failed:', err)
    return NextResponse.json({ error: t('account.api.deleteFailed') }, { status: 500 })
  }
}
