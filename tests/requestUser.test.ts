import type { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getUser } = vi.hoisted(() => ({ getUser: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({
  getSupabaseAdminClient: () => ({ auth: { getUser } }),
}))

import { getRequestUser } from '@/lib/auth/requestUser'

const token = (claims: object) => {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
  return `${b64({ alg: 'HS256' })}.${b64(claims)}.signature`
}
const request = (authorization?: string) =>
  ({ headers: new Headers(authorization ? { authorization } : {}) }) as unknown as NextRequest

const user = {
  id: 'ana',
  email: 'ana@movbe.test',
  email_confirmed_at: '2026-01-01',
  user_metadata: { full_name: ' Ana ' },
  factors: [] as Array<{ status: string }>,
}

describe('getRequestUser', () => {
  beforeEach(() => {
    getUser.mockReset()
  })

  it('needs a Bearer token', async () => {
    expect(await getRequestUser(request())).toBeNull()
    expect(await getRequestUser(request('Basic abc'))).toBeNull()
    expect(getUser).not.toHaveBeenCalled()
  })

  it('rejects tokens the Auth server does not accept', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'bad jwt' } })
    expect(await getRequestUser(request(`Bearer ${token({})}`))).toBeNull()
    getUser.mockRejectedValue(new Error('network'))
    expect(await getRequestUser(request(`Bearer ${token({})}`))).toBeNull()
  })

  it('returns the user with the time of the latest sign-in step', async () => {
    getUser.mockResolvedValue({ data: { user }, error: null })
    const amr = [
      { method: 'password', timestamp: 100 },
      { method: 'totp', timestamp: 160 },
    ]
    expect(await getRequestUser(request(`Bearer ${token({ aal: 'aal1', amr })}`))).toMatchObject({
      uid: 'ana',
      email: 'ana@movbe.test',
      emailVerified: true,
      name: 'Ana',
      authTime: 160,
    })
  })

  it('rejects a password-only session when two-step verification is on', async () => {
    getUser.mockResolvedValue({
      data: { user: { ...user, factors: [{ status: 'verified' }] } },
      error: null,
    })
    expect(await getRequestUser(request(`Bearer ${token({ aal: 'aal1' })}`))).toBeNull()
    expect(await getRequestUser(request(`Bearer ${token({ aal: 'aal2' })}`))).not.toBeNull()
  })
})
