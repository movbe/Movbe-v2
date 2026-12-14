export interface Analytics {
  totalViews: number
  totalVideos: number
  totalSubscribers: number
  topVideos: TopVideo[]
  viewHistory: ViewData[]
}

export interface TopVideo {
  id: string
  title: string
  views: number
  durationSeconds: number
  uploadDate: string
}

export interface ViewData {
  date: string
  views: number
  /** Signed-in people who watched that day */
  users: number
}
