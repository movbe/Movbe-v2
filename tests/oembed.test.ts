import { describe, expect, it, vi } from 'vitest'

import { safeSourceVideoUrl } from '@/lib/shares/oembed'

// oembed.ts imports the Firestore-backed VideoService; stub it so no Firebase app is created.
// vi.mock is hoisted above the imports by vitest.
vi.mock('@/lib/services/VideoService', () => ({ VideoService: class {} }))

describe('safeSourceVideoUrl (C2 clip source allowlist)', () => {
  it('allows https Firebase / Google Storage URLs', () => {
    const url =
      'https://firebasestorage.googleapis.com/v0/b/movbe.appspot.com/o/videos%2Fa.mp4?alt=media&token=t'
    expect(safeSourceVideoUrl(url)).toBe(url)
    expect(safeSourceVideoUrl('https://storage.googleapis.com/bucket/a.mp4')).not.toBeNull()
  })

  it('rejects other hosts, http, and internal addresses', () => {
    for (const raw of [
      'http://firebasestorage.googleapis.com/a.mp4',
      'https://evil.com/a.mp4',
      'https://firebasestorage.googleapis.com.evil.com/a.mp4',
      'https://169.254.169.254/latest',
      'file:///etc/passwd',
      '',
      null,
      undefined,
    ]) {
      expect(safeSourceVideoUrl(raw)).toBeNull()
    }
  })
})
