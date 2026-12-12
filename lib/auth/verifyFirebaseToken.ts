import { createRemoteJWKSet, jwtVerify } from 'jose'
import type { NextRequest } from 'next/server'

/**
 * Server-side verification of Firebase Auth ID tokens (the app's real login system),
 * using Google's public signing keys. No service-account secret is required.
 * See https://firebase.google.com/docs/auth/admin/verify-id-tokens#verify_id_tokens_using_a_third-party_jwt_library
 */
const FIREBASE_JWKS = createRemoteJWKSet(
  new URL(
    'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
  )
)

export interface VerifiedFirebaseUser {
  uid: string
  email: string | null
  emailVerified: boolean
  /** Firebase display name (shown to recipients in voice chains; never the email) */
  name: string | null
  /** When the user last signed in (seconds since epoch), not when the token was issued */
  authTime: number | null
}

export async function verifyFirebaseIdToken(token: string): Promise<VerifiedFirebaseUser | null> {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
  if (!projectId || !token) return null

  try {
    const { payload } = await jwtVerify(token, FIREBASE_JWKS, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
      algorithms: ['RS256'],
    })
    if (typeof payload.sub !== 'string' || !payload.sub) return null

    return {
      uid: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : null,
      emailVerified: payload.email_verified === true,
      name: typeof payload.name === 'string' && payload.name.trim() ? payload.name.trim() : null,
      authTime: typeof payload.auth_time === 'number' ? payload.auth_time : null,
    }
  } catch {
    return null
  }
}

/**
 * Reads `Authorization: Bearer <Firebase ID token>` and returns the verified user, or null.
 */
export async function getRequestUser(request: NextRequest): Promise<VerifiedFirebaseUser | null> {
  const header = request.headers.get('authorization') || ''
  const match = header.match(/^Bearer\s+(.+)$/i)
  if (!match) return null
  return verifyFirebaseIdToken(match[1].trim())
}
