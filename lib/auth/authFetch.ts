'use client'

import { getSupabase } from '@/lib/supabase/client'

/**
 * fetch() wrapper that attaches the signed-in user's access token, so /api/v1 routes can
 * identify them server-side. The token is refreshed automatically when it is about to expire.
 */
export async function authFetch(input: RequestInfo | URL, init: RequestInit = {}) {
  const headers = new Headers(init.headers)
  const { data } = await getSupabase().auth.getSession()
  const token = data.session?.access_token
  if (token && !headers.has('Authorization')) headers.set('Authorization', `Bearer ${token}`)
  return fetch(input, { ...init, headers })
}

/** authFetch for JSON endpoints: returns the body, or throws the server's message. */
export async function apiJson<T>(url: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await authFetch(url, {
    method,
    ...(body !== undefined
      ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : {}),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error((data as { error?: string }).error || `Error ${res.status}`)
  return data as T
}
