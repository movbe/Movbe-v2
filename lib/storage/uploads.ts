import crypto from 'crypto'

import {
  DeleteObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'

import { ApiError } from '@/lib/api/handler'
import { deletePreviewAsset, getR2Client, isR2Configured } from '@/lib/storage/r2'

/**
 * Videos and images go straight from the browser to R2 with a short-lived signed URL (they
 * are too large to pass through the API). The signature fixes the path, type and exact size.
 */

const MB = 1024 * 1024
const IMAGES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
}
const VIDEOS: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'video/x-matroska': 'mkv',
  'video/x-msvideo': 'avi',
}

export const UPLOAD_KINDS = {
  video: { folder: 'videos', maxBytes: 500 * MB, types: VIDEOS },
  thumbnail: { folder: 'thumbnails', maxBytes: 5 * MB, types: IMAGES },
  avatar: { folder: 'avatars', maxBytes: 5 * MB, types: IMAGES },
  cover: { folder: 'covers', maxBytes: 10 * MB, types: IMAGES },
} as const

export type UploadKind = keyof typeof UPLOAD_KINDS

export function isUploadKind(value: unknown): value is UploadKind {
  return typeof value === 'string' && Object.hasOwn(UPLOAD_KINDS, value)
}

function requireR2(): void {
  if (!isR2Configured())
    throw new ApiError('El almacenamiento de archivos no está configurado.', 503)
}

const publicBase = () => process.env.R2_PUBLIC_URL!.replace(/\/+$/, '')

export async function createUpload(
  userId: string,
  kind: UploadKind,
  contentType: string,
  size: number
): Promise<{ uploadUrl: string; publicUrl: string }> {
  requireR2()
  const { folder, maxBytes, types } = UPLOAD_KINDS[kind]
  const ext = (types as Record<string, string>)[contentType]
  if (!ext) throw new ApiError('Formato de archivo no soportado.')
  if (!Number.isInteger(size) || size <= 0 || size > maxBytes) {
    throw new ApiError(`El archivo es demasiado grande. Máximo ${maxBytes / MB} MB.`)
  }
  const key = `${folder}/${userId}/${crypto.randomUUID()}.${ext}`
  const uploadUrl = await getSignedUrl(
    getR2Client(),
    new PutObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME!,
      Key: key,
      ContentType: contentType,
      ContentLength: size,
    }),
    // Both headers signed: the link can't be used for another type or a bigger file
    { expiresIn: 3600, signableHeaders: new Set(['content-type', 'content-length']) }
  )
  return { uploadUrl, publicUrl: `${publicBase()}/${key}` }
}

/** Confirms a URL is a finished upload of this user, of the expected kind. */
export async function assertUploaded(
  userId: string,
  kind: UploadKind,
  url: unknown
): Promise<string> {
  requireR2()
  const prefix = `${publicBase()}/${UPLOAD_KINDS[kind].folder}/${userId}/`
  if (
    typeof url !== 'string' ||
    !url.startsWith(prefix) ||
    !/^[\w.-]+$/.test(url.slice(prefix.length))
  ) {
    throw new ApiError('Archivo no válido.')
  }
  try {
    await getR2Client().send(
      new HeadObjectCommand({
        Bucket: process.env.R2_BUCKET_NAME!,
        Key: url.slice(publicBase().length + 1),
      })
    )
  } catch {
    throw new ApiError('El archivo no terminó de subirse. Intenta de nuevo.')
  }
  return url
}

/** Removes a replaced avatar or cover. Pictures hosted elsewhere (Google) are left alone. */
export async function deleteReplacedUpload(userId: string, url: string | null): Promise<void> {
  if (!url || !isR2Configured() || !url.startsWith(`${publicBase()}/`)) return
  if (!url.includes(`/${userId}/`)) return
  await deletePreviewAsset(url).catch(() => {})
}

/** Deletes everything a user ever uploaded, including uploads that were never published. */
export async function deleteUserUploads(userId: string): Promise<void> {
  if (!isR2Configured()) return
  const Bucket = process.env.R2_BUCKET_NAME!
  for (const { folder } of Object.values(UPLOAD_KINDS)) {
    for (;;) {
      const page = await getR2Client().send(
        new ListObjectsV2Command({ Bucket, Prefix: `${folder}/${userId}/`, MaxKeys: 100 })
      )
      const objects = page.Contents ?? []
      if (objects.length === 0) break
      await Promise.all(
        objects.map(o => getR2Client().send(new DeleteObjectCommand({ Bucket, Key: o.Key! })))
      )
    }
  }
}
