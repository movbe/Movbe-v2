import { decodeJwt } from 'jose'
import type { NextRequest } from 'next/server'

import { getSupabaseAdminClient } from '@/lib/supabase/server'

export interface VerifiedUser {
  uid: string
  email: string | null
  emailVerified: boolean
  /** Display name (shown to recipients in voice chains; never the email) */
  name: string | null
  /** When the user last proved who they are (seconds since epoch), not when the token was issued */
  authTime: number | null
  /** What the sign-up form or Google sent. The user can edit it: validate before trusting it */
  metadata: Record<string, unknown>
}

/** Latest sign-in step recorded in the token (password, Google, authenticator code...). */
function lastAuthTime(amr: unknown): number | null {
  const times = (Array.isArray(amr) ? amr : [])
    .map(entry => Number((entry as { timestamp?: unknown })?.timestamp))
    .filter(t => Number.isFinite(t) && t > 0)
  return times.length ? Math.max(...times) : null
}

/**
 * Verifies a Supabase access token with the Auth server, so deleted users and ended sessions
 * are rejected right away. Accounts with two-step verification must have completed it:
 * otherwise a stolen password would be enough to use the API directly.
 */
export async function verifyAccessToken(token: string): Promise<VerifiedUser | null> {
  const admin = getSupabaseAdminClient()
  if (!admin || !token) return null
  try {
    const { data, error } = await admin.auth.getUser(token)
    if (error || !data.user) return null
    const { user } = data
    const claims = decodeJwt(token)

    const hasSecondFactor = user.factors?.some(f => f.status === 'verified')
    if (hasSecondFactor && claims.aal !== 'aal2') return null

    const metadata = user.user_metadata ?? {}
    const name = [metadata.full_name, metadata.name].find(
      (v): v is string => typeof v === 'string' && v.trim() !== ''
    )
    return {
      uid: user.id,
      email: user.email ?? null,
      emailVerified: Boolean(user.email_confirmed_at),
      name: name?.trim().slice(0, 80) ?? null,
      authTime: lastAuthTime(claims.amr),
      metadata,
    }
  } catch {
    return null
  }
}

/** Reads `Authorization: Bearer <access token>` and returns the verified user, or null. */
export async function getRequestUser(request: NextRequest): Promise<VerifiedUser | null> {
  const header = request.headers.get('authorization') || ''
  const match = header.match(/^Bearer\s+(.+)$/i)
  if (!match) return null
  return verifyAccessToken(match[1].trim())
}
