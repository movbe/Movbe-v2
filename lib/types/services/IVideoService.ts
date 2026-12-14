export interface VideoUploadData {
  title: string
  description?: string
  file: File
  category: string
}

export interface VideoUploadProgress {
  progress: number
  state: 'running' | 'paused' | 'success' | 'error'
  bytesTransferred: number
  totalBytes: number
}
