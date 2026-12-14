import { apiJson } from '@/lib/auth/authFetch'
import type { Comment } from '@/lib/types/entities/comment'

const path = (videoId: string) => `/api/v1/videos/${encodeURIComponent(videoId)}/comments`

export class CommentService {
  async getVideoComments(videoId: string): Promise<Comment[]> {
    return (await apiJson<{ comments: Comment[] }>(path(videoId))).comments
  }

  async addComment(videoId: string, text: string): Promise<Comment> {
    return (await apiJson<{ comment: Comment }>(path(videoId), 'POST', { text })).comment
  }
}
