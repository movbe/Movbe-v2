import type { NextRequest } from 'next/server'

import { getSupabaseAdminClient } from '@/lib/supabase/server'

/**
 * Server-side fixed-window rate limiting for API routes.
 * Uses the Postgres `hit_rate_limit` RPC (migration 003) so limits hold across
 * serverless instances; falls back to an in-process counter in local dev.
 */

export interface RateLimitRule {
  /** Bucket name, e.g. 'shares:create' */
  name: string
  limit: number
  windowSeconds: number
}

export const RATE_LIMITS = {
  shareCreateUser: { name: 'shares:create:user', limit: 10, windowSeconds: 60 },
  shareCreateUserHourly: { name: 'shares:create:user:h', limit: 60, windowSeconds: 3600 },
  voiceLibraryWrite: { name: 'voice-library:write', limit: 10, windowSeconds: 60 },
  fragmentSuggestUser: { name: 'fragments:suggest', limit: 5, windowSeconds: 600 },
  shareEventsIp: { name: 'share-events:ip', limit: 60, windowSeconds: 60 },
  previewViewIp: { name: 'preview-view:ip', limit: 30, windowSeconds: 60 },
  shareVideoIp: { name: 'share-video:ip', limit: 20, windowSeconds: 60 },
  billingUser: { name: 'billing:user', limit: 15, windowSeconds: 60 },
  billingWebhookIp: { name: 'billing-webhook:ip', limit: 120, windowSeconds: 60 },
  accountUser: { name: 'account:user', limit: 30, windowSeconds: 60 },
  accountDelete: { name: 'account:delete', limit: 5, windowSeconds: 600 },
  uploadUser: { name: 'uploads:user', limit: 40, windowSeconds: 3600 },
  videoCreateUser: { name: 'videos:create', limit: 20, windowSeconds: 3600 },
  commentUser: { name: 'comments:user', limit: 10, windowSeconds: 60 },
  interactionUser: { name: 'interactions:user', limit: 60, windowSeconds: 60 },
  videoViewIp: { name: 'video-view:ip', limit: 60, windowSeconds: 60 },
  // One counted view per person and video every half hour
  videoViewOnce: { name: 'video-view:once', limit: 1, windowSeconds: 1800 },
  videoReadIp: { name: 'video-read:ip', limit: 240, windowSeconds: 60 },
  oembedIp: { name: 'oembed:ip', limit: 30, windowSeconds: 60 },
  waitlistIp: { name: 'waitlist:ip', limit: 5, windowSeconds: 600 },
} satisfies Record<string, RateLimitRule>

export interface RateLimitResult {
  allowed: boolean
  retryAfterSeconds: number
}

const memoryCounters = new Map<string, { windowStart: number; count: number }>()

function hitMemory(key: string, windowSeconds: number): number {
  const windowStart = Math.floor(Date.now() / 1000 / windowSeconds) * windowSeconds
  const entry = memoryCounters.get(key)
  if (!entry || entry.windowStart !== windowStart) {
    memoryCounters.set(key, { windowStart, count: 1 })
    if (memoryCounters.size > 10_000) memoryCounters.clear()
    return 1
  }
  entry.count += 1
  return entry.count
}

function secondsUntilWindowEnds(windowSeconds: number): number {
  const now = Date.now() / 1000
  return Math.max(1, Math.ceil(windowSeconds - (now % windowSeconds)))
}

export async function checkRateLimit(
  rule: RateLimitRule,
  identifier: string
): Promise<RateLimitResult> {
  const key = `${rule.name}:${identifier}`
  let count: number

  const supabase = getSupabaseAdminClient()
  if (supabase) {
    const { data, error } = await supabase.rpc('hit_rate_limit', {
      p_key: key,
      p_window_seconds: rule.windowSeconds,
    })
    // Fail open on DB errors (e.g. migration not applied) but keep a per-instance limit
    count = error || typeof data !== 'number' ? hitMemory(key, rule.windowSeconds) : data
  } else {
    count = hitMemory(key, rule.windowSeconds)
  }

  return {
    allowed: count <= rule.limit,
    retryAfterSeconds: secondsUntilWindowEnds(rule.windowSeconds),
  }
}

/** Client IP from proxy headers (Vercel sets x-forwarded-for / x-real-ip). */
export function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim()
    if (first) return first
  }
  return request.headers.get('x-real-ip')?.trim() || 'unknown'
}

export function rateLimitHeaders(result: RateLimitResult): Record<string, string> {
  return { 'Retry-After': String(result.retryAfterSeconds) }
}
