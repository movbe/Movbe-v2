import { STATIC_CATEGORIES } from '@/lib/constants/categories'
import { Category } from '@/lib/types/entities/category'
import { VideoRecord } from '@/lib/types/entities/video'
import { listPublicVideos } from '@/lib/videos/store'

/** Public video feed shown on the homepage and /explore. Never throws. */
export async function loadFeed(
  limit = 24
): Promise<{ videos: VideoRecord[]; categories: Category[] }> {
  const videos = await listPublicVideos(limit).catch(() => [])
  return { videos, categories: STATIC_CATEGORIES }
}
