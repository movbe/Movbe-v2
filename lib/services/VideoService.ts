import { apiJson } from '@/lib/auth/authFetch'
import type { VideoRecord } from '@/lib/types/entities/video'
import type { VideoUploadData, VideoUploadProgress } from '@/lib/types/services/IVideoService'

import { uploadFile, uploadType } from './uploadFile'

const MAX_SIZE = 500 * 1024 * 1024
const MAX_DURATION_SEC = 20 * 60
const ALLOWED_TYPES = [
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-matroska',
  'video/x-msvideo',
]

/** Videos, through /api/v1/videos. Browser only: server code uses lib/videos/store. */
export class VideoService {
  async getPublicVideos(limit = 24): Promise<VideoRecord[]> {
    const { videos } = await apiJson<{ videos: VideoRecord[] }>(`/api/v1/videos?limit=${limit}`)
    return videos
  }

  async getVideoById(videoId: string): Promise<VideoRecord | null> {
    try {
      const { video } = await apiJson<{ video: VideoRecord }>(
        `/api/v1/videos/${encodeURIComponent(videoId)}`
      )
      return video
    } catch {
      return null
    }
  }

  async getVideosByUser(userId: string): Promise<VideoRecord[]> {
    const { videos } = await apiJson<{ videos: VideoRecord[] }>(
      `/api/v1/videos?uploader=${encodeURIComponent(userId)}`
    )
    return videos
  }

  async searchVideos(query: string, limit = 20): Promise<VideoRecord[]> {
    const { videos } = await apiJson<{ videos: VideoRecord[] }>(
      `/api/v1/videos?q=${encodeURIComponent(query)}&limit=${limit}`
    )
    return videos
  }

  /** Never throws: a missed view must not affect playback. */
  async recordVideoView(videoId: string): Promise<void> {
    await apiJson(`/api/v1/videos/${encodeURIComponent(videoId)}/view`, 'POST').catch(() => {})
  }

  /** Uploads the file and its cover image, then publishes the video. Returns its id. */
  async uploadVideo(
    data: VideoUploadData,
    onProgress?: (progress: VideoUploadProgress) => void
  ): Promise<string> {
    // Both are optional extras: some formats can't be read by the browser
    const [duration, cover] = await Promise.all([
      this.getVideoDuration(data.file).catch(() => 0),
      this.captureCover(data.file).catch(() => null),
    ])
    const videoUrl = await uploadFile('video', data.file, (sent, total) =>
      onProgress?.({
        progress: (sent / total) * 100,
        state: 'running',
        bytesTransferred: sent,
        totalBytes: total,
      })
    )
    const thumbnailUrl = cover ? await uploadFile('thumbnail', cover).catch(() => null) : null
    const { id } = await apiJson<{ id: string }>('/api/v1/videos', 'POST', {
      title: data.title,
      description: data.description,
      category: data.category,
      duration,
      videoUrl,
      thumbnailUrl,
    })
    return id
  }

  async validateVideoFile(file: File): Promise<{ isValid: boolean; error?: string }> {
    if (!ALLOWED_TYPES.includes(uploadType(file))) {
      return {
        isValid: false,
        error: 'Formato de archivo no soportado. Use MP4, MOV, AVI, MKV o WebM.',
      }
    }
    if (file.size > MAX_SIZE) {
      return { isValid: false, error: 'El archivo es demasiado grande. Máximo 500MB.' }
    }
    try {
      if ((await this.getVideoDuration(file)) > MAX_DURATION_SEC) {
        return { isValid: false, error: 'El video es demasiado largo. Máximo 20 minutos.' }
      }
    } catch {
      return { isValid: false, error: 'No se pudo verificar la duración del video.' }
    }
    return { isValid: true }
  }

  /** A frame from the first second, as a JPEG at most 1280 px wide. */
  private captureCover(file: File): Promise<Blob> {
    return new Promise((resolve, reject) => {
      const video = document.createElement('video')
      const url = URL.createObjectURL(file)
      const finish = (action: () => void) => {
        clearTimeout(timer)
        URL.revokeObjectURL(url)
        action()
      }
      const fail = () => finish(() => reject(new Error('Could not capture a cover image')))
      const timer = setTimeout(fail, 15_000)

      video.muted = true
      video.playsInline = true
      video.preload = 'auto'
      video.onloadeddata = () => {
        video.currentTime = Math.min(1, (video.duration || 2) / 2)
      }
      video.onseeked = () => {
        const scale = Math.min(1, 1280 / video.videoWidth)
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(video.videoWidth * scale)
        canvas.height = Math.round(video.videoHeight * scale)
        canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height)
        canvas.toBlob(blob => (blob ? finish(() => resolve(blob)) : fail()), 'image/jpeg', 0.8)
      }
      video.onerror = fail
      video.src = url
    })
  }

  private getVideoDuration(file: File): Promise<number> {
    return new Promise((resolve, reject) => {
      const video = document.createElement('video')
      const url = URL.createObjectURL(file)
      video.preload = 'metadata'
      video.onloadedmetadata = () => {
        URL.revokeObjectURL(url)
        if (Number.isFinite(video.duration)) resolve(Math.round(video.duration * 10) / 10)
        else resolve(0)
      }
      video.onerror = () => {
        URL.revokeObjectURL(url)
        reject(new Error('Error loading video metadata'))
      }
      video.src = url
    })
  }
}

export type { VideoRecord as Video } from '@/lib/types/entities/video'
