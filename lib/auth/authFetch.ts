'use client'

import { auth } from '@/lib/firebase'

/**
 * fetch() wrapper that attaches the signed-in Firebase user's ID token so
 * /api/v1 routes can identify the sharer server-side.
 */
export async function authFetch(input: RequestInfo | URL, init: RequestInit = {}) {
  const headers = new Headers(init.headers)
  const token = await auth.currentUser?.getIdToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  return fetch(input, { ...init, headers })
}
