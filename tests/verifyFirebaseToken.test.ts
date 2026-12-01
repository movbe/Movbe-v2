import type { NextRequest } from 'next/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { getRequestUser, verifyFirebaseIdToken } from '@/lib/auth/verifyFirebaseToken'

describe('verifyFirebaseIdToken', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('rejects everything when the Firebase project is not configured', async () => {
    vi.stubEnv('NEXT_PUBLIC_FIREBASE_PROJECT_ID', '')
    expect(await verifyFirebaseIdToken('a.b.c')).toBeNull()
  })

  it('rejects malformed tokens without throwing', async () => {
    vi.stubEnv('NEXT_PUBLIC_FIREBASE_PROJECT_ID', 'movbe-test')
    for (const token of ['', 'not-a-jwt', 'a.b', 'e30.e30.']) {
      expect(await verifyFirebaseIdToken(token)).toBeNull()
    }
  })

  it('rejects unsigned ("alg: none") tokens', async () => {
    vi.stubEnv('NEXT_PUBLIC_FIREBASE_PROJECT_ID', 'movbe-test')
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
    const token = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({
      sub: 'attacker',
      aud: 'movbe-test',
      iss: 'https://securetoken.google.com/movbe-test',
    })}.`
    expect(await verifyFirebaseIdToken(token)).toBeNull()
  })
})

describe('getRequestUser', () => {
  it('returns null without a Bearer header', async () => {
    const req = { headers: new Headers({}) } as unknown as NextRequest
    expect(await getRequestUser(req)).toBeNull()
    const basic = { headers: new Headers({ authorization: 'Basic abc' }) } as unknown as NextRequest
    expect(await getRequestUser(basic)).toBeNull()
  })
})
