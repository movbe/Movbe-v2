import { execFile } from 'child_process'
import fs from 'fs/promises'
import os from 'os'
import path from 'path'
import { promisify } from 'util'

import { getFfmpegPath } from '@/lib/shares/ffmpegBinary'

const execFileAsync = promisify(execFile)

export interface FragmentSuggestion {
  start: number
  end: number
  reason: string
}

const FRAME_COUNT = 8
const MIN_LEN = 3
const MAX_LEN = 10

/** Evenly spaced sample timestamps between 5% and 95% of the video. */
export function sampleTimestamps(durationSec: number, count = FRAME_COUNT): number[] {
  if (!(durationSec > 0)) return []
  const from = durationSec * 0.05
  const to = durationSec * 0.95
  if (count === 1) return [Number(((from + to) / 2).toFixed(2))]
  return Array.from({ length: count }, (_, i) =>
    Number((from + ((to - from) * i) / (count - 1)).toFixed(2))
  )
}

/**
 * Validates model output: numeric, inside the video, 3–10 s long, non-overlapping, max 3.
 * Never trusted as-is — the sharer still has to choose (P7 human-in-the-loop).
 */
export function normalizeSuggestions(raw: unknown, durationSec: number): FragmentSuggestion[] {
  const list =
    raw && typeof raw === 'object' && Array.isArray((raw as { suggestions?: unknown }).suggestions)
      ? (raw as { suggestions: unknown[] }).suggestions
      : []

  const result: FragmentSuggestion[] = []
  for (const item of list) {
    if (!item || typeof item !== 'object') continue
    const { start, end, reason } = item as Record<string, unknown>
    let s = Number(start)
    let e = Number(end)
    if (!Number.isFinite(s) || !Number.isFinite(e)) continue
    s = Math.min(Math.max(0, s), Math.max(0, durationSec - MIN_LEN))
    e = Math.min(Math.max(e, s + MIN_LEN), s + MAX_LEN, durationSec)
    if (e - s < Math.min(MIN_LEN, durationSec)) continue
    if (result.some(r => s < r.end && e > r.start)) continue
    result.push({
      start: Number(s.toFixed(1)),
      end: Number(e.toFixed(1)),
      reason: typeof reason === 'string' ? reason.slice(0, 140) : '',
    })
    if (result.length === 3) break
  }
  return result
}

async function extractFrames(videoUrl: string, timestamps: number[]): Promise<Buffer[]> {
  const bin = await getFfmpegPath()
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'movbe-p7-'))
  try {
    const frames = await Promise.all(
      timestamps.map(async (t, i) => {
        const out = path.join(workDir, `f${i}.jpg`)
        try {
          await execFileAsync(
            bin,
            [
              '-y',
              '-hide_banner',
              '-loglevel',
              'error',
              '-rw_timeout',
              '15000000',
              '-ss',
              t.toFixed(2),
              '-i',
              videoUrl,
              '-frames:v',
              '1',
              '-vf',
              'scale=384:-2',
              '-q:v',
              '6',
              out,
            ],
            { timeout: 25_000, windowsHide: true }
          )
          return await fs.readFile(out)
        } catch {
          return null
        }
      })
    )
    return frames.filter((f): f is Buffer => Boolean(f && f.length > 0))
  } finally {
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => {})
  }
}

/**
 * P7: asks a vision model for 3 candidate preview fragments of a Movbe-hosted video.
 */
export async function suggestFragments(params: {
  videoUrl: string
  durationSec: number
  title: string
}): Promise<FragmentSuggestion[]> {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) throw new Error('OPENAI_API_KEY is not configured')

  const timestamps = sampleTimestamps(params.durationSec)
  const frames = await extractFrames(params.videoUrl, timestamps)
  if (frames.length < 2) throw new Error('Could not sample frames from the video')

  const usedTimestamps = timestamps.slice(0, frames.length)
  const content = [
    {
      type: 'text',
      text:
        `Video title: "${params.title}". Duration: ${params.durationSec.toFixed(1)} s.\n` +
        `Frames are in order, sampled at these timestamps (seconds): ${usedTimestamps.join(', ')}.\n` +
        `Suggest 3 non-overlapping moments (${MIN_LEN}-${MAX_LEN} s each) that would make the most ` +
        'compelling short preview of this video when shared in a chat: visual change, emotional ' +
        'peak, or key information. Answer ONLY with JSON: ' +
        '{"suggestions":[{"start":number,"end":number,"reason":"short reason in Spanish"}]}',
    },
    ...frames.map(f => ({
      type: 'image_url',
      image_url: { url: `data:image/jpeg;base64,${f.toString('base64')}`, detail: 'low' },
    })),
  ]

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: process.env.OPENAI_VISION_MODEL || 'gpt-4o-mini',
      response_format: { type: 'json_object' },
      max_tokens: 400,
      messages: [
        {
          role: 'system',
          content: 'You pick highlight moments from video frames. Reply with JSON only.',
        },
        { role: 'user', content },
      ],
    }),
    signal: AbortSignal.timeout(30_000),
  })

  if (!res.ok) {
    throw new Error(`Vision model request failed (${res.status})`)
  }
  const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> }
  const text = data.choices?.[0]?.message?.content ?? '{}'
  let parsed: unknown = {}
  try {
    parsed = JSON.parse(text)
  } catch {
    parsed = {}
  }
  return normalizeSuggestions(parsed, params.durationSec)
}
