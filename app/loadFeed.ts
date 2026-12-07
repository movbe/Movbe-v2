import { CategoryService } from '@/lib/services/CategoryService'
import { Video, VideoService } from '@/lib/services/VideoService'
import { Category } from '@/lib/types/entities/category'

/** Public video feed shown on the homepage and /explore. Never throws. */
export async function loadFeed(limit = 24): Promise<{ videos: Video[]; categories: Category[] }> {
  const videoService = new VideoService()
  const categoryService = new CategoryService()

  const [videos, categories] = await Promise.all([
    videoService.getPublicVideos(limit).catch(() => [] as Video[]),
    categoryService.getCategories().catch(() => [] as Category[]),
  ])
  return { videos, categories }
}
