import fs from 'fs/promises'
import os from 'os'
import path from 'path'

import { getPlanQuota, type PlanQuotaConfig, type PlanTier } from '@/lib/shares/quotas'
import { getEffectivePlanTier } from '@/lib/billing/store'
import { getSupabaseAdminClient, isSupabaseServerConfigured } from '@/lib/supabase/server'

/**
 * Browsers never query the database: it is accessed only server-side with the
 * service role (RLS has no anon policies). Returns null in local dev without Supabase,
 * which switches to the JSON file store below.
 */
function getDb() {
  const admin = getSupabaseAdminClient()
  if (!admin && isSupabaseServerConfigured()) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY is required for Movbe shares')
  }
  return admin
}

export function isLocalStoreMode(): boolean {
  return !getSupabaseAdminClient() && !isSupabaseServerConfigured()
}

/**
 * Makes sure a profiles row exists for a signed-in user (shares/templates reference it).
 * Never overwrites an existing row, so plan_tier is preserved.
 */
export async function ensureProfile(user: {
  uid: string
  email: string | null
  name?: string | null
}): Promise<void> {
  const supabase = getDb()
  if (!supabase) return
  const { error } = await supabase
    .from('profiles')
    .upsert(
      { id: user.uid, email: user.email, display_name: user.name ?? null },
      { onConflict: 'id', ignoreDuplicates: true }
    )
  if (error) {
    throw new Error(`Supabase profile upsert failed: ${error.message}`)
  }
}

export interface ShareAssets {
  webp?: string
  mp4?: string
  gif?: string
  jpgWaveform?: string
  /** Real fragment + original sound + sharer voice, sent as a file (Movbe-hosted videos) */
  shareVideo?: string
  /** Round face picture (photo or first camera frame), PNG with transparency */
  avatar?: string
  /** The sharer's camera recording (square, silent MP4), played in the preview page bubble */
  cameraVideo?: string
}

export interface ShareRecord {
  id: string
  shortId: string
  sharerId: string | null
  parentShareId: string | null
  originalUrl: string
  title: string
  description: string
  sourceThumbnailUrl: string | null
  segmentStart: number
  segmentEnd: number
  audioUrl: string | null
  audioDurationSec: number | null
  transcript: string | null
  assets: ShareAssets
  options: {
    ctaLabel?: string
    ctaUrl?: string
    /** Plan-based branding, resolved when the share is created */
    hideBranding?: boolean
  }
  /** P9: ISO timestamp after which the preview is unavailable */
  expiresAt: string | null
  /** P9: maximum number of recipient opens (taps); 1 = one-time view */
  maxViews: number | null
  status: 'processing' | 'ready' | 'failed'
  createdAt: string
}

/** P3: a per-recipient version of a share with its own voice note */
export interface ShareVariantRecord {
  id: string
  shareId: string
  token: string
  recipientLabel: string
  audioUrl: string | null
  audioDurationSec: number | null
  transcript: string | null
  assets: ShareAssets
  createdAt: string
}

export interface AudioTemplateRecord {
  id: string
  userId: string
  title: string
  audioUrl: string
  durationSec: number
  transcript: string | null
  createdAt: string
}

interface LocalStoreData {
  shares: ShareRecord[]
  events: Array<{
    shareId: string
    eventType: string
    recipientToken?: string | null
    userAgent?: string
    createdAt: string
  }>
  audioTemplates: AudioTemplateRecord[]
  variants?: ShareVariantRecord[]
}

// Overridable so tests never touch the developer's local store
const getLocalStorePath = () =>
  process.env.MOVBE_LOCAL_STORE_PATH || path.join(os.tmpdir(), 'movbe-v2-dev-store.json')

async function readLocalStore(): Promise<LocalStoreData> {
  try {
    const raw = await fs.readFile(getLocalStorePath(), 'utf-8')
    const data = JSON.parse(raw) as LocalStoreData
    data.variants ??= []
    return data
  } catch {
    return { shares: [], events: [], audioTemplates: [], variants: [] }
  }
}

async function writeLocalStore(data: LocalStoreData): Promise<void> {
  await fs.writeFile(getLocalStorePath(), JSON.stringify(data, null, 2), 'utf-8')
}

export async function createShareRecord(
  input: Omit<ShareRecord, 'createdAt'>
): Promise<ShareRecord> {
  const now = new Date().toISOString()
  const record: ShareRecord = { ...input, createdAt: now }

  const supabase = getDb()
  if (supabase) {
    const { error } = await supabase.from('shares').insert({
      id: record.id,
      short_id: record.shortId,
      sharer_id: record.sharerId,
      parent_share_id: record.parentShareId,
      original_url: record.originalUrl,
      title: record.title,
      description: record.description,
      source_thumbnail_url: record.sourceThumbnailUrl,
      segment_start: record.segmentStart,
      segment_end: record.segmentEnd,
      audio_url: record.audioUrl,
      audio_duration_sec: record.audioDurationSec,
      transcript: record.transcript,
      assets: record.assets,
      options: record.options,
      expires_at: record.expiresAt,
      max_views: record.maxViews,
      status: record.status,
    })
    if (error) {
      throw new Error(`Supabase shares insert failed: ${error.message}`)
    }
    return record
  }

  const store = await readLocalStore()
  store.shares.unshift(record)
  await writeLocalStore(store)
  return record
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapShareRow(data: any): ShareRecord {
  return {
    id: data.id,
    shortId: data.short_id,
    sharerId: data.sharer_id,
    parentShareId: data.parent_share_id,
    originalUrl: data.original_url,
    title: data.title,
    description: data.description,
    sourceThumbnailUrl: data.source_thumbnail_url,
    segmentStart: Number(data.segment_start),
    segmentEnd: Number(data.segment_end),
    audioUrl: data.audio_url,
    audioDurationSec: data.audio_duration_sec ? Number(data.audio_duration_sec) : null,
    transcript: data.transcript,
    assets: (data.assets as ShareAssets) || {},
    options: (data.options as ShareRecord['options']) || {},
    expiresAt: data.expires_at ?? null,
    maxViews: data.max_views ?? null,
    status: data.status,
    createdAt: data.created_at,
  }
}

// ---------------------------------------------------------------------------
// P9: availability (expiry + view limit)
// ---------------------------------------------------------------------------

export type ShareUnavailableReason = 'expired' | 'view_limit'

/** Recipient opens ("tap" events) of a share, across all of its recipient links. */
export async function countShareOpens(shareId: string): Promise<number> {
  const supabase = getDb()
  if (supabase) {
    const { count } = await supabase
      .from('share_events')
      .select('id', { count: 'exact', head: true })
      .eq('share_id', shareId)
      .eq('event_type', 'tap')
    return count ?? 0
  }
  const store = await readLocalStore()
  return store.events.filter(e => e.shareId === shareId && e.eventType === 'tap').length
}

export function isShareExpired(share: Pick<ShareRecord, 'expiresAt'>, now = new Date()): boolean {
  return Boolean(share.expiresAt && new Date(share.expiresAt).getTime() <= now.getTime())
}

/**
 * Returns why a share can no longer be opened, or null if it is available.
 * Opens are recorded by the /v page, so once `opens >= maxViews` the share is used up.
 */
export async function getShareUnavailableReason(
  share: ShareRecord
): Promise<ShareUnavailableReason | null> {
  if (isShareExpired(share)) return 'expired'
  if (share.maxViews && (await countShareOpens(share.id)) >= share.maxViews) {
    return 'view_limit'
  }
  return null
}

// ---------------------------------------------------------------------------
// P3: per-recipient variants
// ---------------------------------------------------------------------------

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapVariantRow(row: any): ShareVariantRecord {
  return {
    id: row.id,
    shareId: row.share_id,
    token: row.token,
    recipientLabel: row.recipient_label ?? '',
    audioUrl: row.audio_url,
    audioDurationSec: row.audio_duration_sec ? Number(row.audio_duration_sec) : null,
    transcript: row.transcript,
    assets: (row.assets as ShareAssets) || {},
    createdAt: row.created_at,
  }
}

export async function createShareVariant(
  input: Omit<ShareVariantRecord, 'createdAt'>
): Promise<ShareVariantRecord> {
  const record: ShareVariantRecord = { ...input, createdAt: new Date().toISOString() }
  const supabase = getDb()
  if (supabase) {
    const { error } = await supabase.from('share_variants').insert({
      id: record.id,
      share_id: record.shareId,
      token: record.token,
      recipient_label: record.recipientLabel,
      audio_url: record.audioUrl,
      audio_duration_sec: record.audioDurationSec,
      transcript: record.transcript,
      assets: record.assets,
    })
    if (error) throw new Error(`Supabase share_variants insert failed: ${error.message}`)
    return record
  }
  const store = await readLocalStore()
  store.variants!.unshift(record)
  await writeLocalStore(store)
  return record
}

export async function getShareVariant(
  shareId: string,
  token: string
): Promise<ShareVariantRecord | null> {
  if (!/^[A-Za-z0-9_-]{6,32}$/.test(token)) return null
  const supabase = getDb()
  if (supabase) {
    const { data } = await supabase
      .from('share_variants')
      .select('*')
      .eq('share_id', shareId)
      .eq('token', token)
      .maybeSingle()
    return data ? mapVariantRow(data) : null
  }
  const store = await readLocalStore()
  return store.variants!.find(v => v.shareId === shareId && v.token === token) ?? null
}

export interface ShareVariantSummary extends ShareVariantRecord {
  opens: number
  previewViews: number
}

/** Variants of a share with per-recipient open counts (owner-only view). */
export async function listShareVariants(shareId: string): Promise<ShareVariantSummary[]> {
  const supabase = getDb()
  let variants: ShareVariantRecord[]
  let events: Array<{ recipientToken: string | null; eventType: string }>

  if (supabase) {
    const { data } = await supabase
      .from('share_variants')
      .select('*')
      .eq('share_id', shareId)
      .order('created_at', { ascending: false })
    variants = (data || []).map(mapVariantRow)
    const { data: ev } = await supabase
      .from('share_events')
      .select('recipient_token, event_type')
      .eq('share_id', shareId)
      .not('recipient_token', 'is', null)
    events = (ev || []).map(e => ({ recipientToken: e.recipient_token, eventType: e.event_type }))
  } else {
    const store = await readLocalStore()
    variants = store.variants!.filter(v => v.shareId === shareId)
    events = store.events
      .filter(e => e.shareId === shareId && e.recipientToken)
      .map(e => ({ recipientToken: e.recipientToken ?? null, eventType: e.eventType }))
  }

  return variants.map(v => ({
    ...v,
    opens: events.filter(e => e.recipientToken === v.token && e.eventType === 'tap').length,
    previewViews: events.filter(e => e.recipientToken === v.token && e.eventType === 'preview_view')
      .length,
  }))
}

// ---------------------------------------------------------------------------
// P10: share-as-modifier (re-share count; never gates access)
// ---------------------------------------------------------------------------

/** Number of re-shares descending from `share` (all hops). */
export async function getReshareCount(share: ShareRecord): Promise<number> {
  const supabase = getDb()
  if (supabase) {
    const { data, error } = await supabase.rpc('get_share_chain', { target_share_id: share.id })
    if (error || !Array.isArray(data)) return 0
    return Math.max(0, data.length - 1)
  }
  const store = await readLocalStore()
  let count = 0
  let frontier = [share.id]
  const seen = new Set(frontier)
  while (frontier.length > 0) {
    const children = store.shares.filter(
      s => s.parentShareId && frontier.includes(s.parentShareId) && !seen.has(s.id)
    )
    children.forEach(c => seen.add(c.id))
    count += children.length
    frontier = children.map(c => c.id)
  }
  return count
}

export async function getShareByShortId(shortId: string): Promise<ShareRecord | null> {
  const supabase = getDb()
  if (supabase) {
    const { data, error } = await supabase
      .from('shares')
      .select('*')
      .eq('short_id', shortId)
      .maybeSingle()

    if (error || !data) return null
    return mapShareRow(data)
  }

  const store = await readLocalStore()
  return store.shares.find(s => s.shortId === shortId) ?? null
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function getShareById(id: string): Promise<ShareRecord | null> {
  if (!UUID_REGEX.test(id)) return null
  const supabase = getDb()
  if (supabase) {
    const { data, error } = await supabase.from('shares').select('*').eq('id', id).maybeSingle()
    if (error || !data) return null
    return mapShareRow(data)
  }

  const store = await readLocalStore()
  return store.shares.find(s => s.id === id) ?? null
}

export interface VoiceChainHop {
  shortId: string
  sharerName: string | null
  audioUrl: string
  audioDurationSec: number | null
  createdAt: string
}

export const MAX_VOICE_CHAIN_HOPS = 5

/**
 * C6 / P6: the chain of voice notes that led to `share`, oldest first, ending with `share`.
 * Walks parent_share_id upward (at most MAX_VOICE_CHAIN_HOPS earlier voices).
 */
export async function getVoiceChain(share: ShareRecord): Promise<VoiceChainHop[]> {
  const shares: ShareRecord[] = [share]
  const seen = new Set([share.id])
  let current = share
  while (current.parentShareId && shares.length <= MAX_VOICE_CHAIN_HOPS) {
    const parent = await getShareById(current.parentShareId)
    if (!parent || seen.has(parent.id)) break
    seen.add(parent.id)
    shares.unshift(parent)
    current = parent
  }

  const names = new Map<string, string | null>()
  const supabase = getDb()
  const sharerIds = Array.from(new Set(shares.map(s => s.sharerId).filter(Boolean))) as string[]
  if (supabase && sharerIds.length > 0) {
    const { data } = await supabase.from('profiles').select('id, display_name').in('id', sharerIds)
    for (const row of data || []) names.set(row.id, row.display_name ?? null)
  }

  return shares
    .filter((s, index) => {
      if (!s.audioUrl) return false
      if (index === shares.length - 1) return true
      // P9: never surface the voice of an expired or view-limited earlier share
      return !isShareExpired(s) && !s.maxViews
    })
    .map(s => ({
      shortId: s.shortId,
      sharerName: s.sharerId ? (names.get(s.sharerId) ?? null) : null,
      audioUrl: s.audioUrl as string,
      audioDurationSec: s.audioDurationSec,
      createdAt: s.createdAt,
    }))
}

export async function recordShareEvent(params: {
  shareId: string
  eventType: 'preview_view' | 'tap' | 'reshare' | 'cta_click'
  /** P3: which recipient link the event came from */
  recipientToken?: string | null
  userAgent?: string
}): Promise<void> {
  const supabase = getDb()
  if (supabase) {
    await supabase.from('share_events').insert({
      share_id: params.shareId,
      event_type: params.eventType,
      recipient_token: params.recipientToken ?? null,
      user_agent: params.userAgent ?? null,
    })
    return
  }

  const store = await readLocalStore()
  store.events.push({
    shareId: params.shareId,
    eventType: params.eventType,
    recipientToken: params.recipientToken ?? null,
    userAgent: params.userAgent,
    createdAt: new Date().toISOString(),
  })
  await writeLocalStore(store)
}

export async function listAudioTemplates(userId?: string): Promise<AudioTemplateRecord[]> {
  const supabase = getDb()
  if (supabase) {
    if (!userId) return []
    const { data } = await supabase
      .from('audio_templates')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })

    return (data || []).map(row => ({
      id: row.id,
      userId: row.user_id,
      title: row.title,
      audioUrl: row.audio_url,
      durationSec: Number(row.duration_sec),
      transcript: row.transcript,
      createdAt: row.created_at,
    }))
  }

  const store = await readLocalStore()
  return userId ? store.audioTemplates.filter(t => t.userId === userId) : store.audioTemplates
}

/**
 * True if `audioUrl` is one of the user's own Voice Library templates.
 * Prevents reusing another sharer's recorded voice via existingAudioUrl.
 */
export async function userOwnsTemplateAudio(userId: string, audioUrl: string): Promise<boolean> {
  const supabase = getDb()
  if (supabase) {
    const { data } = await supabase
      .from('audio_templates')
      .select('id')
      .eq('user_id', userId)
      .eq('audio_url', audioUrl)
      .limit(1)
      .maybeSingle()
    return Boolean(data)
  }

  const store = await readLocalStore()
  return store.audioTemplates.some(t => t.userId === userId && t.audioUrl === audioUrl)
}

export async function saveAudioTemplate(
  tpl: Omit<AudioTemplateRecord, 'createdAt'>
): Promise<AudioTemplateRecord> {
  const record: AudioTemplateRecord = { ...tpl, createdAt: new Date().toISOString() }
  const supabase = getDb()
  if (supabase) {
    const { error } = await supabase.from('audio_templates').insert({
      id: record.id,
      user_id: record.userId,
      title: record.title,
      audio_url: record.audioUrl,
      duration_sec: record.durationSec,
      transcript: record.transcript,
    })
    if (error) {
      throw new Error(`Supabase audio_templates insert failed: ${error.message}`)
    }
    return record
  }

  const store = await readLocalStore()
  store.audioTemplates.unshift(record)
  await writeLocalStore(store)
  return record
}

export interface ShareQuotaStatus {
  planTier: PlanTier
  usedThisMonth: number
  monthlyLimit: number | null
  maxAudioSeconds: number
  canCreateShare: boolean
  features: Omit<PlanQuotaConfig, 'monthlyShares' | 'maxAudioSeconds'>
}

function planFeatures(quota: PlanQuotaConfig): ShareQuotaStatus['features'] {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { monthlyShares, maxAudioSeconds, ...features } = quota
  return features
}

export async function getUserShareQuotaStatus(userId?: string | null): Promise<ShareQuotaStatus> {
  const supabase = getDb()
  if (!supabase) {
    // Local dev / unconfigured Supabase: every feature on for MVP testing
    const all = getPlanQuota('enterprise')
    return {
      planTier: 'enterprise',
      usedThisMonth: 0,
      monthlyLimit: null,
      maxAudioSeconds: all.maxAudioSeconds,
      canCreateShare: true,
      features: planFeatures(all),
    }
  }

  if (!userId) {
    // Anonymous users cannot create shares
    const free = getPlanQuota('free')
    return {
      planTier: 'free',
      usedThisMonth: 0,
      monthlyLimit: 0,
      maxAudioSeconds: free.maxAudioSeconds,
      canCreateShare: false,
      features: planFeatures(free),
    }
  }

  // Manual profile tier, own Mercado Pago subscription, or team Business seat
  const planTier: PlanTier = await getEffectivePlanTier(userId)
  const quota = getPlanQuota(planTier)

  const monthStart = new Date()
  monthStart.setUTCDate(1)
  monthStart.setUTCHours(0, 0, 0, 0)

  const { count } = await supabase
    .from('shares')
    .select('id', { count: 'exact', head: true })
    .eq('sharer_id', userId)
    .gte('created_at', monthStart.toISOString())

  const usedThisMonth = count ?? 0
  const canCreateShare = quota.monthlyShares === null || usedThisMonth < quota.monthlyShares

  return {
    planTier,
    usedThisMonth,
    monthlyLimit: quota.monthlyShares,
    maxAudioSeconds: quota.maxAudioSeconds,
    canCreateShare,
    features: planFeatures(quota),
  }
}

export interface ShareAnalyticsSummary {
  totalShares: number
  previewViews: number
  taps: number
  reshares: number
  ctaClicks: number
  recentShares: Array<{
    shortId: string
    title: string
    createdAt: string
    views: number
    taps: number
    reshares: number
    ctaClicks: number
  }>
}

export async function getShareAnalytics(sharerId?: string | null): Promise<ShareAnalyticsSummary> {
  const supabase = getDb()
  if (supabase) {
    // Never return other users' shares: no sharer => empty analytics
    const { data: sharesRows } = sharerId
      ? await supabase
          .from('shares')
          .select('id, short_id, title, created_at')
          .eq('sharer_id', sharerId)
          .order('created_at', { ascending: false })
          .limit(20)
      : { data: [] }
    const shares = sharesRows || []
    if (shares.length === 0) {
      return {
        totalShares: 0,
        previewViews: 0,
        taps: 0,
        reshares: 0,
        ctaClicks: 0,
        recentShares: [],
      }
    }

    const shareIds = shares.map(s => s.id)
    const { data: eventsRows } = await supabase
      .from('share_events')
      .select('share_id, event_type')
      .in('share_id', shareIds)

    const events = eventsRows || []
    const byShare = new Map<
      string,
      { views: number; taps: number; reshares: number; ctaClicks: number }
    >()

    let previewViews = 0
    let taps = 0
    let reshares = 0
    let ctaClicks = 0

    for (const ev of events) {
      const stats = byShare.get(ev.share_id) ?? {
        views: 0,
        taps: 0,
        reshares: 0,
        ctaClicks: 0,
      }
      if (ev.event_type === 'preview_view') {
        stats.views++
        previewViews++
      } else if (ev.event_type === 'tap') {
        stats.taps++
        taps++
      } else if (ev.event_type === 'reshare') {
        stats.reshares++
        reshares++
      } else if (ev.event_type === 'cta_click') {
        stats.ctaClicks++
        ctaClicks++
      }
      byShare.set(ev.share_id, stats)
    }

    return {
      totalShares: shares.length,
      previewViews,
      taps,
      reshares,
      ctaClicks,
      recentShares: shares.map(s => {
        const stats = byShare.get(s.id) ?? { views: 0, taps: 0, reshares: 0, ctaClicks: 0 }
        return {
          shortId: s.short_id,
          title: s.title || 'Video compartido con Movbe',
          createdAt: s.created_at,
          ...stats,
        }
      }),
    }
  }

  const store = await readLocalStore()
  const shares = store.shares.slice(0, 20)
  const byShare = new Map<
    string,
    { views: number; taps: number; reshares: number; ctaClicks: number }
  >()
  let previewViews = 0
  let taps = 0
  let reshares = 0
  let ctaClicks = 0

  for (const ev of store.events) {
    const stats = byShare.get(ev.shareId) ?? { views: 0, taps: 0, reshares: 0, ctaClicks: 0 }
    if (ev.eventType === 'preview_view') {
      stats.views++
      previewViews++
    } else if (ev.eventType === 'tap') {
      stats.taps++
      taps++
    } else if (ev.eventType === 'reshare') {
      stats.reshares++
      reshares++
    } else if (ev.eventType === 'cta_click') {
      stats.ctaClicks++
      ctaClicks++
    }
    byShare.set(ev.shareId, stats)
  }

  return {
    totalShares: store.shares.length,
    previewViews,
    taps,
    reshares,
    ctaClicks,
    recentShares: shares.map(s => {
      const stats = byShare.get(s.id) ?? { views: 0, taps: 0, reshares: 0, ctaClicks: 0 }
      return {
        shortId: s.shortId,
        title: s.title,
        createdAt: s.createdAt,
        ...stats,
      }
    }),
  }
}
