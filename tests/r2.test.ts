import { afterEach, describe, expect, it, vi } from 'vitest'

import { getR2Endpoint } from '@/lib/storage/r2'

describe('getR2Endpoint', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('uses the default endpoint when no jurisdiction is set', () => {
    vi.stubEnv('R2_ACCOUNT_ID', 'abc123')
    vi.stubEnv('R2_JURISDICTION', '')
    expect(getR2Endpoint()).toBe('https://abc123.r2.cloudflarestorage.com')
  })

  it('adds the jurisdiction subdomain for jurisdictional buckets', () => {
    vi.stubEnv('R2_ACCOUNT_ID', 'abc123')
    vi.stubEnv('R2_JURISDICTION', ' US ')
    expect(getR2Endpoint()).toBe('https://abc123.us.r2.cloudflarestorage.com')
  })

  it('accepts the S3 API URL pasted into R2_ACCOUNT_ID', () => {
    const id = '0123456789abcdef0123456789abcdef'
    vi.stubEnv('R2_JURISDICTION', '')
    vi.stubEnv('R2_ACCOUNT_ID', `https://${id}.us.r2.cloudflarestorage.com/movbe`)
    expect(getR2Endpoint()).toBe(`https://${id}.us.r2.cloudflarestorage.com`)

    vi.stubEnv('R2_JURISDICTION', 'us')
    expect(getR2Endpoint()).toBe(`https://${id}.us.r2.cloudflarestorage.com`)

    vi.stubEnv('R2_ACCOUNT_ID', `https://${id}.r2.cloudflarestorage.com`)
    vi.stubEnv('R2_JURISDICTION', '')
    expect(getR2Endpoint()).toBe(`https://${id}.r2.cloudflarestorage.com`)
  })
})
