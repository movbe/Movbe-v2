export interface Comment {
  id: string
  videoId: string
  userId: string
  userName: string
  text: string
  createdAt: string
  likeCount: number
  replies: Comment[]
}
