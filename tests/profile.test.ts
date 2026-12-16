import { beforeEach, describe, expect, it, vi } from 'vitest'

import { FakeSupabase } from './helpers/fakeSupabase'

let db: FakeSupabase
vi.mock('@/lib/supabase/server', () => ({ getSupabaseAdminClient: () => db }))
vi.mock('@/lib/storage/uploads', () => ({
  assertUploaded: async (_uid: string, _kind: string, url: string) => url,
  deleteReplacedUpload: async () => {},
}))

import { ageFrom, getMyAccount, updateMyAccount } from '@/lib/account/profile'

const user = (metadata: Record<string, unknown> = {}) => ({
  uid: 'ana',
  email: 'ana@movbe.test',
  emailVerified: true,
  name: 'Ana',
  authTime: 1,
  metadata,
})

describe('ageFrom', () => {
  const now = new Date('2026-12-12T12:00:00Z')
  it('counts full years and rejects impossible dates', () => {
    expect(ageFrom('2008-12-12', now)).toBe(18)
    expect(ageFrom('2008-12-13', now)).toBe(17)
    for (const bad of ['2030-01-01', '1800-01-01', '2000-02-31', '12/12/2000', '', null, 5]) {
      expect(ageFrom(bad, now), String(bad)).toBeNull()
    }
  })
})

describe('my account', () => {
  beforeEach(() => {
    db = new FakeSupabase()
  })

  it('creates the profile from the sign-up form, once', async () => {
    const signUp = {
      first_name: 'Ana',
      last_name: 'Ruiz',
      date_of_birth: '1990-05-01',
      terms_accepted: true,
    }
    expect((await getMyAccount(user(signUp))).profile).toMatchObject({
      displayName: 'Ana',
      ageVerified: true,
      dateOfBirth: '1990-05-01',
    })
    await getMyAccount(user(signUp))
    expect(db.rows('profiles')).toHaveLength(1)
  })

  it('does not verify minors or sign-ups without terms', async () => {
    const metadata = { date_of_birth: '2020-01-01', terms_accepted: true }
    expect((await getMyAccount(user(metadata))).profile.ageVerified).toBe(false)
    const noTerms = { date_of_birth: '1990-01-01' }
    expect((await getMyAccount(user(noTerms))).profile.ageVerified).toBe(false)
  })

  it('checks the age on the server', async () => {
    const age = (dateOfBirth: string, acceptTerms = true) =>
      updateMyAccount(user(), { dateOfBirth, acceptTerms })
    await expect(age('2020-01-01')).rejects.toMatchObject({ status: 403 })
    await expect(age('1990-01-01', false)).rejects.toMatchObject({ status: 400 })
    expect((await age('1990-01-01')).profile.ageVerified).toBe(true)
    // Can't be changed afterwards
    expect((await age('1991-01-01')).profile.dateOfBirth).toBe('1990-01-01')
  })

  it('ignores fields the user may not change', async () => {
    await updateMyAccount(user(), {
      displayName: ' Ana R ',
      role: 'admin',
      plan_tier: 'enterprise',
      ageVerified: true,
      notifications: { email: false, hacked: true, likes: 'no' },
    })
    const row = db.rows('profiles')[0]
    expect(row).toMatchObject({ display_name: 'Ana R', age_verified: false })
    expect(row.role).toBe('normal')
    expect(row.plan_tier).toBeUndefined()
    expect(row.notification_settings).toMatchObject({ email: false, likes: true })
    expect(row.notification_settings.hacked).toBeUndefined()
  })

  it('saves the chosen language and rejects unsupported ones', async () => {
    expect((await getMyAccount(user())).profile.locale).toBeNull()
    expect((await updateMyAccount(user(), { locale: 'en' })).profile.locale).toBe('en')
    expect(db.rows('profiles')[0].locale).toBe('en')
    await expect(updateMyAccount(user(), { locale: 'fr' })).rejects.toMatchObject({ status: 400 })
  })
})
