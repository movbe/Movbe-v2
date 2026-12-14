import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { safeSourceVideoUrl } from '@/lib/shares/oembed'

describe('safeSourceVideoUrl (C2 clip source allowlist)', () => {
  beforeEach(() => vi.stubEnv('R2_PUBLIC_URL', 'https://cdn.movbe.test/'))
  afterEach(() => vi.unstubAllEnvs())

  it('allows videos in our own bucket', () => {
    const url = 'https://cdn.movbe.test/videos/ana/a.mp4'
    expect(safeSourceVideoUrl(url)).toBe(url)
  })

  it('rejects other hosts and folders, http, and internal addresses', () => {
    for (const raw of [
      'http://cdn.movbe.test/videos/ana/a.mp4',
      'https://cdn.movbe.test.evil.com/videos/a.mp4',
      'https://cdn.movbe.test/videos/../audio/private.webm',
      'https://evil.com/videos/a.mp4',
      'https://169.254.169.254/latest',
      'file:///etc/passwd',
      '',
      null,
      undefined,
    ]) {
      expect(safeSourceVideoUrl(raw), String(raw)).toBeNull()
    }
  })
})
