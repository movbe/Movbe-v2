import { Comment } from '../entities/comment'

/** The signed-in user's like (true) or dislike (false) of a video. */
export interface VideoLike {
  videoId: string
  userId: string
  isLike: boolean
}

/**
 * Interfaz para el componente VideoInteractions
 */
export interface VideoInteractionsProps {
  videoId: string
  likes: number
  dislikes: number
  isLiked: boolean
  isDisliked: boolean
  isSaved: boolean
  rating: number
  ratingCount?: number
  userRating: number
  comments: Comment[]
  className?: string
  showComments?: boolean
}

/**
 * Interfaz para el estado local de likes del usuario
 */
export interface UserLikeStatus {
  isLiked: boolean
  isDisliked: boolean
}
