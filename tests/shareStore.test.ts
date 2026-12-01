import crypto from 'crypto'
import fs from 'fs'
import os from 'os'
import path from 'path'

import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import {
  countShareOpens,
  createShareRecord,
  createShareVariant,
  getReshareCount,
  getShareByShortId,
  getShareUnavailableReason,
  getShareVariant,
  getUserShareQuotaStatus,
  getVoiceChain,
  isLocalStoreMode,
  isShareExpired,
  listShareVariants,
  recordShareEvent,
  type ShareRecord,
} from '@/lib/shares/shareStore'

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'movbe-store-test-'))
let counter = 0

beforeEach(() => {
  process.env.MOVBE_LOCAL_STORE_PATH = path.join(tmpDir, `store-${++counter}.json`)
})

afterAll(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true })
})

function makeShare(overrides: Partial<ShareRecord> = {}): Omit<ShareRecord, 'createdAt'> {
  const id = crypto.randomUUID()
  return {
    id,
    shortId: `s${id.slice(0, 7)}`,
    sharerId: null,
    parentShareId: null,
    originalUrl: 'https://www.youtube.com/watch?v=abc',
    title: 'Video',
    description: 'Nota',
    sourceThumbnailUrl: null,
    segmentStart: 0,
    segmentEnd: 8,
    audioUrl: `/previews/audio/${id}.webm`,
    audioDurationSec: 6,
    transcript: null,
    assets: {},
    options: {},
    expiresAt: null,
    maxViews: null,
    status: 'ready',
    ...overrides,
  }
}

describe('local store mode', () => {
  it('runs without Supabase and grants every feature for dev testing', async () => {
    expect(isLocalStoreMode()).toBe(true)
    const quota = await getUserShareQuotaStatus(null)
    expect(quota.canCreateShare).toBe(true)
    expect(quota.features.expiringPreviewsEnabled).toBe(true)
  })

  it('round-trips a share', async () => {
    const share = await createShareRecord(makeShare({ title: 'Casa El Poblado' }))
    expect((await getShareByShortId(share.shortId))?.title).toBe('Casa El Poblado')
    expect(await getShareByShortId('missing1')).toBeNull()
  })
})

describe('P9 availability', () => {
  it('detects expiry', () => {
    expect(isShareExpired({ expiresAt: null })).toBe(false)
    expect(isShareExpired({ expiresAt: new Date(Date.now() - 1000).toISOString() })).toBe(true)
    expect(isShareExpired({ expiresAt: new Date(Date.now() + 60_000).toISOString() })).toBe(false)
  })

  it('reports expired shares', async () => {
    const share = await createShareRecord(
      makeShare({ expiresAt: new Date(Date.now() - 1000).toISOString() })
    )
    expect(await getShareUnavailableReason(share)).toBe('expired')
  })

  it('one-time view: available once, then used up', async () => {
    const share = await createShareRecord(makeShare({ maxViews: 1 }))
    expect(await getShareUnavailableReason(share)).toBeNull()
    await recordShareEvent({ shareId: share.id, eventType: 'tap' })
    expect(await countShareOpens(share.id)).toBe(1)
    expect(await getShareUnavailableReason(share)).toBe('view_limit')
  })

  it('preview_view events (link unfurls) do not consume views', async () => {
    const share = await createShareRecord(makeShare({ maxViews: 1 }))
    await recordShareEvent({ shareId: share.id, eventType: 'preview_view' })
    await recordShareEvent({ shareId: share.id, eventType: 'preview_view' })
    expect(await getShareUnavailableReason(share)).toBeNull()
  })
})

describe('C6 / P6 voice chain and P10 re-share count', () => {
  it('walks parents oldest-first and counts descendants', async () => {
    const a = await createShareRecord(makeShare())
    const b = await createShareRecord(makeShare({ parentShareId: a.id }))
    const c = await createShareRecord(makeShare({ parentShareId: b.id }))
    await createShareRecord(makeShare({ parentShareId: a.id }))

    const chain = await getVoiceChain(c)
    expect(chain.map(h => h.shortId)).toEqual([a.shortId, b.shortId, c.shortId])

    expect(await getReshareCount(a)).toBe(3)
    expect(await getReshareCount(b)).toBe(1)
    expect(await getReshareCount(c)).toBe(0)
  })

  it('omits the voices of expired or view-limited earlier shares', async () => {
    const expired = await createShareRecord(
      makeShare({ expiresAt: new Date(Date.now() - 1000).toISOString() })
    )
    const limited = await createShareRecord(makeShare({ parentShareId: expired.id, maxViews: 3 }))
    const latest = await createShareRecord(makeShare({ parentShareId: limited.id }))

    const chain = await getVoiceChain(latest)
    expect(chain.map(h => h.shortId)).toEqual([latest.shortId])
  })

  it('stops at the hop limit and survives cycles', async () => {
    const shares: ShareRecord[] = []
    let parent: string | null = null
    for (let i = 0; i < 9; i++) {
      const s = await createShareRecord(makeShare({ parentShareId: parent }))
      shares.push(s)
      parent = s.id
    }
    const chain = await getVoiceChain(shares[8])
    expect(chain.length).toBeLessThanOrEqual(6)
    expect(chain[chain.length - 1].shortId).toBe(shares[8].shortId)
  })
})

describe('P3 recipient variants', () => {
  it('creates, finds and counts opens per recipient', async () => {
    const share = await createShareRecord(makeShare())
    await createShareVariant({
      id: crypto.randomUUID(),
      shareId: share.id,
      token: 'tokCarlos01',
      recipientLabel: 'Carlos',
      audioUrl: '/a.webm',
      audioDurationSec: 4,
      transcript: null,
      assets: {},
    })
    await createShareVariant({
      id: crypto.randomUUID(),
      shareId: share.id,
      token: 'tokAna00001',
      recipientLabel: 'Ana',
      audioUrl: '/b.webm',
      audioDurationSec: 5,
      transcript: null,
      assets: {},
    })

    expect((await getShareVariant(share.id, 'tokCarlos01'))?.recipientLabel).toBe('Carlos')
    expect(await getShareVariant(share.id, 'nope-token')).toBeNull()
    expect(await getShareVariant(crypto.randomUUID(), 'tokCarlos01')).toBeNull()

    await recordShareEvent({ shareId: share.id, eventType: 'tap', recipientToken: 'tokCarlos01' })
    await recordShareEvent({ shareId: share.id, eventType: 'tap', recipientToken: 'tokCarlos01' })
    await recordShareEvent({
      shareId: share.id,
      eventType: 'preview_view',
      recipientToken: 'tokAna00001',
    })

    const byLabel = Object.fromEntries(
      (await listShareVariants(share.id)).map(v => [v.recipientLabel, v])
    )
    expect(byLabel.Carlos.opens).toBe(2)
    expect(byLabel.Ana.opens).toBe(0)
    expect(byLabel.Ana.previewViews).toBe(1)
  })
})
