import { describe, expect, it } from 'vitest'

import { buildShareVideoGraph } from '@/lib/shares/previewComposer'
import { MAX_FRAGMENT_SEC, MIN_FRAGMENT_SEC } from '@/lib/shares/validation'

describe('buildShareVideoGraph', () => {
  it('without a bubble only scales the source into [vout]', () => {
    const graph = buildShareVideoGraph(720, null)
    expect(graph).toMatch(/^\[0:v\]scale=.*\[vout\]$/)
    expect(graph).not.toContain('overlay')
  })

  it('puts the photo bubble bottom-left at 30% of the short side, for the whole clip', () => {
    const graph = buildShareVideoGraph(720, 'photo')
    expect(graph).toContain('[2:v]format=rgba[bub0]')
    expect(graph).toContain("scale2ref=w='trunc(min(main_w,main_h)*0.3/2)*2'")
    expect(graph).toContain("overlay=x='trunc(min(W,H)*0.04)':y='H-h-trunc(min(W,H)*0.04)'")
    expect(graph).toMatch(/\[vout\]$/)
  })

  it('cuts the camera round with the mask and ring, and drops it when the recording ends', () => {
    const graph = buildShareVideoGraph(540, 'camera')
    expect(graph).toContain('[2:v]setpts=PTS-STARTPTS')
    expect(graph).toContain('[cam][mask]alphamerge')
    expect(graph).toContain('[round][4:v]overlay=shortest=1[bub0]')
    expect(graph).toContain('eof_action=pass')
    expect(graph).toContain('min(540,iw)')
  })
})

describe('clip length', () => {
  it('lets the sharer pick 3 to 30 seconds', () => {
    expect(MIN_FRAGMENT_SEC).toBe(3)
    expect(MAX_FRAGMENT_SEC).toBe(30)
  })
})
