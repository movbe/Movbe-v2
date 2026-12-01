import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  isAllowedExistingAudioUrl,
  isValidShortId,
  parseSafeHttpUrl,
} from '@/lib/shares/validation'

describe('parseSafeHttpUrl', () => {
  it('accepts http(s) URLs', () => {
    expect(parseSafeHttpUrl('https://movbe.com.co/watch/abc')?.hostname).toBe('movbe.com.co')
    expect(parseSafeHttpUrl('  http://example.com  ')).not.toBeNull()
  })

  it('rejects dangerous or malformed schemes', () => {
    for (const raw of ['javascript:alert(1)', 'data:text/html,hi', 'file:///etc/passwd', 'nope']) {
      expect(parseSafeHttpUrl(raw)).toBeNull()
    }
  })
})

describe('isValidShortId', () => {
  it('accepts nanoid-style ids and rejects others', () => {
    expect(isValidShortId('mdedJjp0')).toBe(true)
    expect(isValidShortId('a_b-C9')).toBe(true)
    expect(isValidShortId('abc')).toBe(false)
    expect(isValidShortId('../etc')).toBe(false)
    expect(isValidShortId('x'.repeat(33))).toBe(false)
  })
})

describe('isAllowedExistingAudioUrl (SSRF guard)', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('allows local preview / voice-library paths without traversal', () => {
    expect(isAllowedExistingAudioUrl('/voice-library/abc.webm')).toBe(true)
    expect(isAllowedExistingAudioUrl('/previews/audio/x.webm')).toBe(true)
    expect(isAllowedExistingAudioUrl('/voice-library/../.env')).toBe(false)
  })

  it('allows only the configured R2 public origin', () => {
    vi.stubEnv('R2_PUBLIC_URL', 'https://cdn.movbe.test/')
    expect(isAllowedExistingAudioUrl('https://cdn.movbe.test/voice-library/a.webm')).toBe(true)
    expect(isAllowedExistingAudioUrl('https://cdn.movbe.test.evil.com/a.webm')).toBe(false)
    expect(isAllowedExistingAudioUrl('http://169.254.169.254/latest/meta-data')).toBe(false)
  })
})
