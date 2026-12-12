import { NextRequest, NextResponse } from 'next/server'

import { deleteAccountData } from '@/lib/account/deleteAccountData'
import { getRequestUser } from '@/lib/auth/verifyFirebaseToken'
import { checkRateLimit, RATE_LIMITS, rateLimitHeaders } from '@/lib/utils/apiRateLimit'

export const runtime = 'nodejs'
export const maxDuration = 60

/** A stolen session must not be enough to erase an account: the sign-in has to be recent. */
const MAX_AUTH_AGE_SECONDS = 10 * 60

/**
 * Deletes the caller's server-side data and stops their subscription. The browser then
 * deletes the Firebase data and the sign-in itself (see AccountDeletionService).
 */
export async function DELETE(request: NextRequest) {
  const user = await getRequestUser(request)
  if (!user) {
    return NextResponse.json({ error: 'Inicia sesión para continuar.' }, { status: 401 })
  }
  if (!user.authTime || Date.now() / 1000 - user.authTime > MAX_AUTH_AGE_SECONDS) {
    return NextResponse.json(
      { error: 'Vuelve a iniciar sesión para eliminar tu cuenta.', code: 'recent_login' },
      { status: 403 }
    )
  }
  const rl = await checkRateLimit(RATE_LIMITS.billingUser, user.uid)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Demasiadas solicitudes. Intenta de nuevo en un momento.' },
      { status: 429, headers: rateLimitHeaders(rl) }
    )
  }
  try {
    await deleteAccountData(user)
    return NextResponse.json({ ok: true })
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[movbe] Account deletion failed:', err)
    return NextResponse.json(
      { error: 'No pudimos eliminar todos tus datos. Intenta de nuevo en unos minutos.' },
      { status: 500 }
    )
  }
}
