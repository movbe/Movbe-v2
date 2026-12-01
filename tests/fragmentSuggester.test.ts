import { describe, expect, it } from 'vitest'

import { normalizeSuggestions, sampleTimestamps } from '@/lib/shares/fragmentSuggester'

describe('sampleTimestamps', () => {
  it('spreads samples between 5% and 95% of the video', () => {
    const ts = sampleTimestamps(100, 8)
    expect(ts).toHaveLength(8)
    expect(ts[0]).toBe(5)
    expect(ts[7]).toBe(95)
    expect([...ts].sort((a, b) => a - b)).toEqual(ts)
  })

  it('returns nothing for invalid durations', () => {
    expect(sampleTimestamps(0)).toEqual([])
    expect(sampleTimestamps(NaN)).toEqual([])
  })
})

describe('normalizeSuggestions (P7 output is never trusted)', () => {
  it('keeps valid suggestions and clamps them into the video', () => {
    const out = normalizeSuggestions(
      {
        suggestions: [
          { start: 10, end: 16, reason: 'Gol' },
          { start: 95, end: 120, reason: 'Final' },
        ],
      },
      100
    )
    expect(out[0]).toEqual({ start: 10, end: 16, reason: 'Gol' })
    expect(out[1].end).toBeLessThanOrEqual(100)
    expect(out[1].end - out[1].start).toBeGreaterThanOrEqual(3)
  })

  it('enforces 3–10 s length', () => {
    const [short, long] = normalizeSuggestions(
      {
        suggestions: [
          { start: 5, end: 5.5 },
          { start: 40, end: 90 },
        ],
      },
      100
    )
    expect(short.end - short.start).toBe(3)
    expect(long.end - long.start).toBe(10)
  })

  it('drops overlapping, malformed and extra suggestions', () => {
    const out = normalizeSuggestions(
      {
        suggestions: [
          { start: 10, end: 15 },
          { start: 12, end: 18 }, // overlaps
          { start: 'x', end: 4 }, // malformed
          null,
          { start: 30, end: 35 },
          { start: 50, end: 55 },
          { start: 70, end: 75 }, // 4th valid -> dropped
        ],
      },
      100
    )
    expect(out.map(s => s.start)).toEqual([10, 30, 50])
  })

  it('handles garbage input', () => {
    expect(normalizeSuggestions(null, 60)).toEqual([])
    expect(normalizeSuggestions({ suggestions: 'nope' }, 60)).toEqual([])
  })
})
