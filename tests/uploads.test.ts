import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { getR2Client } from '@/lib/storage/r2'
import { assertUploaded, createUpload } from '@/lib/storage/uploads'

describe('direct uploads', () => {
  beforeEach(() => {
    vi.stubEnv('R2_ACCOUNT_ID', 'acc')
    vi.stubEnv('R2_ACCESS_KEY_ID', 'key')
    vi.stubEnv('R2_SECRET_ACCESS_KEY', 'secret')
    vi.stubEnv('R2_BUCKET_NAME', 'movbe')
    vi.stubEnv('R2_PUBLIC_URL', 'https://cdn.movbe.test/')
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it("signs a link for the user's own folder that fixes type and size", async () => {
    const { uploadUrl, publicUrl } = await createUpload('ana', 'video', 'video/mp4', 1234)
    expect(publicUrl).toMatch(/^https:\/\/cdn\.movbe\.test\/videos\/ana\/[0-9a-f-]{36}\.mp4$/)
    const url = new URL(uploadUrl)
    expect(url.pathname).toContain(publicUrl.slice('https://cdn.movbe.test'.length))
    expect(url.searchParams.get('X-Amz-SignedHeaders')).toBe('content-length;content-type;host')
    // Browsers could not send the checksum the SDK adds by default
    expect(uploadUrl.toLowerCase()).not.toContain('checksum')
  })

  it('refuses other formats, SVG, empty and oversized files', async () => {
    const bad: Array<[Parameters<typeof createUpload>[1], string, number]> = [
      ['video', 'text/html', 10],
      ['avatar', 'image/svg+xml', 10],
      ['avatar', 'image/png', 0],
      ['avatar', 'image/png', NaN],
      ['avatar', 'image/png', 6 * 1024 * 1024],
      ['video', 'video/mp4', 501 * 1024 * 1024],
    ]
    for (const args of bad) await expect(createUpload('ana', ...args)).rejects.toThrow()
  })

  it("only accepts finished uploads from the user's own folder", async () => {
    const send = vi.spyOn(getR2Client(), 'send').mockImplementation(async () => ({}))
    const mine = 'https://cdn.movbe.test/avatars/ana/a.png'
    expect(await assertUploaded('ana', 'avatar', mine)).toBe(mine)
    for (const url of [
      'https://cdn.movbe.test/avatars/leo/a.png',
      'https://cdn.movbe.test/avatars/ana/../leo/a.png',
      'https://cdn.movbe.test/videos/ana/a.mp4',
      'https://evil.test/avatars/ana/a.png',
      null,
    ]) {
      await expect(assertUploaded('ana', 'avatar', url)).rejects.toThrow()
    }
    send.mockImplementation(async () => {
      throw new Error('NotFound')
    })
    await expect(assertUploaded('ana', 'avatar', mine)).rejects.toThrow(/no terminó/)
  })
})
