import { apiJson } from '@/lib/auth/authFetch'
import { translate } from '@/lib/i18n'
import type { UploadKind } from '@/lib/storage/uploads'

/** Browsers report some formats with other names, or not at all. */
const TYPE_BY_EXTENSION: Record<string, string> = {
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  mkv: 'video/x-matroska',
  avi: 'video/x-msvideo',
}

export function uploadType(file: Blob & { name?: string }): string {
  const ext = file.name?.split('.').pop()?.toLowerCase() ?? ''
  return TYPE_BY_EXTENSION[ext] ?? file.type
}

/** Uploads a file directly to storage and returns its public URL. */
export async function uploadFile(
  kind: UploadKind,
  file: Blob & { name?: string },
  onProgress?: (sent: number, total: number) => void
): Promise<string> {
  const contentType = uploadType(file)
  const { uploadUrl, publicUrl } = await apiJson<{ uploadUrl: string; publicUrl: string }>(
    '/api/v1/uploads',
    'POST',
    { kind, contentType, size: file.size }
  )
  // XMLHttpRequest because fetch can't report upload progress
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', uploadUrl)
    xhr.setRequestHeader('Content-Type', contentType)
    xhr.upload.onprogress = e => onProgress?.(e.loaded, e.total)
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new Error(translate('account.errors.uploadFailed', { status: xhr.status })))
    xhr.onerror = () => reject(new Error(translate('account.errors.uploadConnectionLost')))
    xhr.send(file)
  })
  return publicUrl
}
