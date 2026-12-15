import { describe, expect, it } from 'vitest'

import { buildShareAudioMix, shareVideoLength } from '@/lib/shares/previewComposer'

describe('shareVideoLength', () => {
  const clip = { url: 'https://example.test/v.mp4', start: 10, end: 18 }

  it('uses the selected fragment when the voice is shorter', () => {
    expect(shareVideoLength(clip, 3)).toBe(8)
  })

  it('extends past the fragment so a longer voice is never cut off', () => {
    expect(shareVideoLength(clip, 12)).toBe(12)
  })

  it('enforces a 3 s minimum and a 30 s maximum', () => {
    expect(shareVideoLength({ ...clip, end: 11 }, 1)).toBe(3)
    expect(shareVideoLength(clip, 90)).toBe(30)
  })
})

describe('buildShareAudioMix', () => {
  const graph = buildShareAudioMix(4, 10)

  it('ducks the original sound while the voice plays, then fades it back in', () => {
    expect(graph).toContain('[0:a]')
    expect(graph).toContain(
      "volume='if(lt(t,4.00),0.25,if(lt(t,4.60),0.25+(1-0.25)*(t-4.00)/0.6,1))':eval=frame"
    )
  })

  it('keeps the voice near its recorded level instead of over-boosting it', () => {
    expect(graph).toContain('volume=1.1,')
    expect(graph).not.toContain('volume=1.6')
  })

  it('pads both tracks to the clip length and mixes them into [aout]', () => {
    expect(graph.match(/apad,atrim=0:10\.00/g)).toHaveLength(2)
    expect(graph).toMatch(/\[orig\]\[voice\]amix=inputs=2.*\[aout\]$/)
  })
})
