import { ApiError, isUuid } from '@/lib/api/handler'
import { STATIC_CATEGORIES } from '@/lib/constants/categories'
import { createI18n } from '@/lib/i18n'
import { getServerT } from '@/lib/i18n/server'
import { getSupabaseAdminClient } from '@/lib/supabase/server'
import type { Analytics } from '@/lib/types/entities/analytics'
import type { Comment } from '@/lib/types/entities/comment'
import type { PublicProfile } from '@/lib/types/entities/user'
import type { VideoInteractionState, VideoRecord } from '@/lib/types/entities/video'

/** Videos, comments, reactions, ratings, views and followers. Server only. */

/** Error text in the visitor's language; Spanish when there is no request (scripts, tests). */
function errorText(key: string): string {
  try {
    return getServerT()(key)
  } catch {
    return createI18n('es').t(key)
  }
}

function db() {
  const client = getSupabaseAdminClient()
  if (!client) throw new ApiError(errorText('feed.api.databaseNotConfigured'), 503)
  return client
}

function check(error: { message: string } | null): void {
  if (error) throw new Error(`Database query failed: ${error.message}`)
}

// Named because likes, ratings and comments also link videos with profiles
const VIDEO_COLUMNS = '*, profiles!videos_uploader_id_fkey(display_name)'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapVideo(row: any): VideoRecord {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    thumbnailURL: row.thumbnail_url,
    uploaderId: row.uploader_id,
    uploaderName: row.profiles?.display_name || 'Usuario',
    category: row.category,
    tags: row.tags ?? [],
    commentCount: row.comment_count,
    visibility: row.visibility,
    videoURLs: { original: row.video_url },
    language: row.language,
    status: row.status,
    uploadDate: row.created_at,
    publishedAt: row.created_at,
    duration: Number(row.duration),
    viewCount: row.view_count,
    likeCount: row.like_count,
    dislikeCount: row.dislike_count,
    rating: Number(row.rating),
    ratingCount: row.rating_count,
  }
}

export async function listPublicVideos(limit = 24): Promise<VideoRecord[]> {
  const { data, error } = await db()
    .from('videos')
    .select(VIDEO_COLUMNS)
    .eq('visibility', 'public')
    .eq('status', 'published')
    .order('created_at', { ascending: false })
    .limit(limit)
  check(error)
  return (data ?? []).map(mapVideo)
}

/** A channel's videos; only the owner also sees private and unlisted ones. */
export async function listChannelVideos(
  channelId: string,
  viewerId: string | null
): Promise<VideoRecord[]> {
  let query = db().from('videos').select(VIDEO_COLUMNS).eq('uploader_id', channelId)
  if (viewerId !== channelId) {
    query = query.eq('visibility', 'public').eq('status', 'published')
  }
  const { data, error } = await query.order('created_at', { ascending: false }).limit(200)
  check(error)
  return (data ?? []).map(mapVideo)
}

export async function searchVideos(text: string, limit = 20): Promise<VideoRecord[]> {
  const { data, error } = await db()
    .rpc('search_videos', { p_query: text, p_limit: limit })
    .select(VIDEO_COLUMNS)
  check(error)
  return ((data as unknown[]) ?? []).map(mapVideo)
}

/** Null when it doesn't exist or the viewer may not see it. Unlisted videos open by link. */
export async function getVideo(
  id: string,
  viewerId: string | null = null
): Promise<VideoRecord | null> {
  if (!isUuid(id)) return null
  const { data, error } = await db().from('videos').select(VIDEO_COLUMNS).eq('id', id).maybeSingle()
  check(error)
  if (!data) return null
  const video = mapVideo(data)
  const open = video.visibility !== 'private' && video.status === 'published'
  return open || video.uploaderId === viewerId ? video : null
}

export async function requireVideo(id: string, viewerId: string | null): Promise<VideoRecord> {
  const video = await getVideo(id, viewerId)
  if (!video) throw new ApiError(errorText('feed.api.videoNotFound'), 404)
  return video
}

export interface NewVideo {
  title: unknown
  description: unknown
  category: unknown
  duration: unknown
  videoUrl: string
  thumbnailUrl: string
}

export async function createVideo(uploaderId: string, input: NewVideo): Promise<string> {
  const title = typeof input.title === 'string' ? input.title.trim() : ''
  if (!title || title.length > 200) throw new ApiError(errorText('feed.api.titleLength'))
  if (!STATIC_CATEGORIES.some(c => c.name === input.category)) {
    throw new ApiError(errorText('feed.api.invalidCategory'))
  }
  const description =
    typeof input.description === 'string' ? input.description.trim().slice(0, 5000) : ''
  const seconds = Number(input.duration)
  const { data, error } = await db()
    .from('videos')
    .insert({
      uploader_id: uploaderId,
      title,
      description,
      category: input.category,
      duration: Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, 86_400) : 0,
      video_url: input.videoUrl,
      thumbnail_url: input.thumbnailUrl,
    })
    .select('id')
    .single()
  check(error)
  return data!.id as string
}

export async function recordView(videoId: string, viewerId: string | null): Promise<void> {
  const { error } = await db()
    .from('video_views')
    .insert({ video_id: videoId, viewer_id: viewerId })
  check(error)
}

// ---------------------------------------------------------------------------
// Reactions and ratings
// ---------------------------------------------------------------------------

export async function getInteraction(
  videoId: string,
  userId: string
): Promise<VideoInteractionState> {
  const [reaction, rating] = await Promise.all([
    db()
      .from('video_reactions')
      .select('is_like')
      .eq('video_id', videoId)
      .eq('user_id', userId)
      .maybeSingle(),
    db()
      .from('video_ratings')
      .select('rating')
      .eq('video_id', videoId)
      .eq('user_id', userId)
      .maybeSingle(),
  ])
  check(reaction.error ?? rating.error)
  return { isLike: reaction.data?.is_like ?? null, rating: rating.data?.rating ?? null }
}

/** true = like, false = dislike, null = neither */
export async function setReaction(
  videoId: string,
  userId: string,
  isLike: boolean | null
): Promise<void> {
  const table = db().from('video_reactions')
  const { error } =
    isLike === null
      ? await table.delete().eq('video_id', videoId).eq('user_id', userId)
      : await table.upsert(
          { video_id: videoId, user_id: userId, is_like: isLike },
          { onConflict: 'video_id,user_id' }
        )
  check(error)
}

export async function setRating(videoId: string, userId: string, rating: number): Promise<void> {
  const { error } = await db()
    .from('video_ratings')
    .upsert({ video_id: videoId, user_id: userId, rating }, { onConflict: 'video_id,user_id' })
  check(error)
}

// ---------------------------------------------------------------------------
// Comments
// ---------------------------------------------------------------------------

const COMMENT_COLUMNS =
  'id, video_id, user_id, body, created_at, profiles!video_comments_user_id_fkey(display_name)'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapComment(row: any): Comment {
  return {
    id: row.id,
    videoId: row.video_id,
    userId: row.user_id,
    userName: row.profiles?.display_name || 'Usuario',
    text: row.body,
    createdAt: row.created_at,
    likeCount: 0,
    replies: [],
  }
}

export async function listComments(videoId: string): Promise<Comment[]> {
  const { data, error } = await db()
    .from('video_comments')
    .select(COMMENT_COLUMNS)
    .eq('video_id', videoId)
    .order('created_at', { ascending: false })
    .limit(200)
  check(error)
  return (data ?? []).map(mapComment)
}

export async function addComment(videoId: string, userId: string, text: string): Promise<Comment> {
  const { data, error } = await db()
    .from('video_comments')
    .insert({ video_id: videoId, user_id: userId, body: text })
    .select(COMMENT_COLUMNS)
    .single()
  check(error)
  return mapComment(data)
}

// ---------------------------------------------------------------------------
// Channels
// ---------------------------------------------------------------------------

export interface ChannelView {
  profile: PublicProfile
  subscriberCount: number
  isSubscribed: boolean
}

/** What anyone may see about a user: never the email, birth date or real name. */
export async function getChannel(
  channelId: string,
  viewerId: string | null
): Promise<ChannelView | null> {
  const { data, error } = await db()
    .from('profiles')
    .select('id, display_name, avatar_url, cover_image_url, created_at')
    .eq('id', channelId)
    .maybeSingle()
  check(error)
  if (!data) return null

  const followers = await db()
    .from('channel_followers')
    .select('follower_id', { count: 'exact', head: true })
    .eq('channel_id', channelId)
  check(followers.error)

  let isSubscribed = false
  if (viewerId && viewerId !== channelId) {
    const own = await db()
      .from('channel_followers')
      .select('follower_id')
      .eq('channel_id', channelId)
      .eq('follower_id', viewerId)
      .maybeSingle()
    check(own.error)
    isSubscribed = Boolean(own.data)
  }
  return {
    profile: {
      uid: data.id,
      displayName: data.display_name,
      photoURL: data.avatar_url,
      coverImageURL: data.cover_image_url,
      createdAt: data.created_at,
    },
    subscriberCount: followers.count ?? 0,
    isSubscribed,
  }
}

export async function setFollowing(
  channelId: string,
  followerId: string,
  following: boolean
): Promise<void> {
  if (channelId === followerId) throw new ApiError(errorText('feed.api.cannotFollowSelf'))
  const table = db().from('channel_followers')
  const { error } = following
    ? await table.upsert(
        { channel_id: channelId, follower_id: followerId },
        { onConflict: 'channel_id,follower_id', ignoreDuplicates: true }
      )
    : await table.delete().eq('channel_id', channelId).eq('follower_id', followerId)
  check(error)
}

// ---------------------------------------------------------------------------
// Analytics
// ---------------------------------------------------------------------------

export async function getChannelAnalytics(userId: string, days: number): Promise<Analytics> {
  const [stats, videos, channel] = await Promise.all([
    db().rpc('channel_view_stats', { p_uploader: userId, p_days: days }),
    db()
      .from('videos')
      .select('id, title, view_count, duration, created_at')
      .eq('uploader_id', userId)
      .order('view_count', { ascending: false })
      .limit(1000),
    getChannel(userId, null),
  ])
  check(stats.error ?? videos.error)
  const rows = videos.data ?? []
  return {
    totalViews: rows.reduce((sum, v) => sum + v.view_count, 0),
    totalVideos: rows.length,
    totalSubscribers: channel?.subscriberCount ?? 0,
    topVideos: rows.slice(0, 5).map(v => ({
      id: v.id,
      title: v.title,
      views: v.view_count,
      durationSeconds: Number(v.duration),
      uploadDate: v.created_at,
    })),
    viewHistory: ((stats.data as Array<Record<string, unknown>>) ?? []).map(d => ({
      date: String(d.day),
      views: Number(d.views),
      users: Number(d.viewers),
    })),
  }
}
