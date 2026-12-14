import { apiJson } from '@/lib/auth/authFetch'
import type { VideoInteractionState } from '@/lib/types/entities/video'
import type { VideoLike } from '@/lib/types/services/IVideoInteractions'

const path = (videoId: string) => `/api/v1/videos/${encodeURIComponent(videoId)}/interaction`

/** The signed-in user's own likes and ratings. */
export class VideoInteractionService {
  async getInteraction(videoId: string): Promise<VideoInteractionState> {
    return apiJson<VideoInteractionState>(path(videoId))
  }

  async getUserVideoLike(userId: string, videoId: string): Promise<VideoLike | null> {
    const { isLike } = await this.getInteraction(videoId)
    return isLike === null ? null : { videoId, userId, isLike }
  }

  /** Likes or dislikes; repeating the same one removes it. */
  async toggleVideoLike(userId: string, videoId: string, isLike: boolean): Promise<void> {
    const current = await this.getInteraction(videoId)
    await apiJson(path(videoId), 'PUT', { isLike: current.isLike === isLike ? null : isLike })
  }

  async rateVideo(videoId: string, rating: number): Promise<void> {
    await apiJson(path(videoId), 'PUT', { rating })
  }
}
