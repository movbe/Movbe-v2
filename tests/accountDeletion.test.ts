import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { FakeSupabase } from './helpers/fakeSupabase'

let db: FakeSupabase
const { removed, mocks } = vi.hoisted(() => ({
  removed: [] as string[],
  mocks: { stopAllCharges: vi.fn(), authTime: 0 },
}))

vi.mock('@/lib/supabase/server', () => ({ getSupabaseAdminClient: () => db }))
vi.mock('@/lib/billing/service', () => ({ stopAllCharges: mocks.stopAllCharges }))
vi.mock('@/lib/storage/r2', () => ({
  deletePreviewAsset: async (url: string) => void removed.push(url),
}))
vi.mock('@/lib/storage/uploads', () => ({
  deleteUserUploads: async (uid: string) => void removed.push(`${uid}-uploads`),
}))
vi.mock('@/lib/utils/apiRateLimit', () => ({
  checkRateLimit: async () => ({ allowed: true }),
  rateLimitHeaders: () => ({}),
  RATE_LIMITS: { accountDelete: {} },
}))
vi.mock('@/lib/auth/requestUser', () => ({
  getRequestUser: async (req: NextRequest) =>
    req.headers.get('authorization')
      ? {
          uid: 'ana',
          email: 'Ana@movbe.test',
          emailVerified: true,
          name: 'Ana',
          authTime: mocks.authTime,
        }
      : null,
}))

import { DELETE } from '@/app/api/v1/account/route'

const call = (auth = true) =>
  DELETE(
    new NextRequest('https://movbe.test/api/v1/account', {
      method: 'DELETE',
      headers: auth ? { authorization: 'Bearer t' } : {},
    })
  )

describe('DELETE /api/v1/account', () => {
  beforeEach(() => {
    removed.length = 0
    mocks.stopAllCharges.mockReset().mockResolvedValue(undefined)
    mocks.authTime = Date.now() / 1000 - 30
    db = new FakeSupabase()
    for (const uid of ['ana', 'leo']) {
      db.insertRow('profiles', { id: uid })
      // More than one page for Ana
      for (let i = 0; i < (uid === 'ana' ? 60 : 1); i++) {
        db.insertRow('shares', {
          id: `${uid}-${i}`,
          sharer_id: uid,
          audio_url: `${uid}-audio-${i}`,
          assets: { mp4: `${uid}-mp4-${i}`, gif: undefined },
        })
      }
      db.insertRow('share_variants', {
        share_id: `${uid}-0`,
        audio_url: `${uid}-variant`,
        assets: {},
      })
      db.insertRow('audio_templates', { user_id: uid, audio_url: `${uid}-template` })
      db.insertRow('waitlist', { email: `${uid}@movbe.test` })
    }
  })

  it('needs a signed-in user who signed in recently', async () => {
    expect((await call(false)).status).toBe(401)
    mocks.authTime = Date.now() / 1000 - 3600
    expect((await call()).status).toBe(403)
    expect(db.rows('shares')).toHaveLength(61)
  })

  it("deletes every file and row of the user and nobody else's", async () => {
    expect((await call()).status).toBe(200)
    expect(mocks.stopAllCharges).toHaveBeenCalledWith('ana')
    expect(removed).toHaveLength(60 * 2 + 1 + 1 + 1)
    expect(removed.every(url => url.startsWith('ana-'))).toBe(true)
    expect(db.deletedLogins).toEqual(['ana'])
    for (const table of ['profiles', 'shares', 'audio_templates', 'waitlist']) {
      expect(db.rows(table), table).toHaveLength(1)
    }
  })

  it('deletes nothing when the subscription could not be stopped', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    mocks.stopAllCharges.mockRejectedValue(new Error('Mercado Pago down'))
    expect((await call()).status).toBe(500)
    expect(removed).toHaveLength(0)
    expect(db.deletedLogins).toEqual([])
    expect(db.rows('profiles')).toHaveLength(2)
  })
})
