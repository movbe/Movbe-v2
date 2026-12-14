import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import fs from 'fs/promises'
import path from 'path'

export function isR2Configured(): boolean {
  return Boolean(
    process.env.R2_ACCOUNT_ID &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY &&
      process.env.R2_BUCKET_NAME &&
      process.env.R2_PUBLIC_URL
  )
}

let s3Client: S3Client | null = null

/**
 * S3 endpoint for the bucket. Buckets created with a jurisdiction (e.g. "us", "eu")
 * live at <account>.<jurisdiction>.r2.cloudflarestorage.com; the plain endpoint
 * answers "The specified bucket does not exist" for them.
 */
export function getR2Endpoint(): string {
  const raw = process.env.R2_ACCOUNT_ID?.trim() ?? ''
  // Also accept the "S3 API" URL copied from the bucket's settings page,
  // e.g. https://<account>.us.r2.cloudflarestorage.com/<bucket>
  const fromUrl = raw.match(
    /^(?:https?:\/\/)?([0-9a-f]{32})(?:\.([a-z]+))?\.r2\.cloudflarestorage\.com/i
  )
  const accountId = fromUrl ? fromUrl[1] : raw
  const jurisdiction = (process.env.R2_JURISDICTION?.trim() || fromUrl?.[2] || '').toLowerCase()
  return jurisdiction
    ? `https://${accountId}.${jurisdiction}.r2.cloudflarestorage.com`
    : `https://${accountId}.r2.cloudflarestorage.com`
}

export function getR2Client(): S3Client {
  if (!s3Client) {
    s3Client = new S3Client({
      region: 'auto',
      endpoint: getR2Endpoint(),
      // The default adds a checksum browsers can't send with a signed upload link
      requestChecksumCalculation: 'WHEN_REQUIRED',
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID!,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
      },
    })
  }
  return s3Client
}

/**
 * Deletes a file previously returned by uploadPreviewAsset. URLs that aren't ours (e.g. a
 * YouTube thumbnail used as a fallback) and files already gone are ignored.
 */
export async function deletePreviewAsset(url: string): Promise<void> {
  const baseUrl = process.env.R2_PUBLIC_URL?.replace(/\/+$/, '')
  if (baseUrl && url.startsWith(`${baseUrl}/`)) {
    if (!isR2Configured()) throw new Error('R2 is not configured; cannot delete stored files')
    const key = url.slice(baseUrl.length + 1)
    await getR2Client().send(
      new DeleteObjectCommand({ Bucket: process.env.R2_BUCKET_NAME!, Key: key })
    )
    return
  }
  if (url.startsWith('/previews/')) {
    const baseDir = path.resolve(process.cwd(), 'public', 'previews')
    const localPath = path.resolve(baseDir, url.slice('/previews/'.length))
    if (localPath.startsWith(`${baseDir}${path.sep}`)) await fs.rm(localPath, { force: true })
  }
}

/**
 * Uploads a buffer to Cloudflare R2 (0-egress) if configured,
 * or falls back to `public/previews/<key>` in local development.
 */
export async function uploadPreviewAsset(
  key: string,
  body: Buffer,
  contentType: string
): Promise<string> {
  const normalizedKey = key.replace(/^\/+/, '')
  if (!normalizedKey || normalizedKey.includes('..') || normalizedKey.includes('\\')) {
    throw new Error('Invalid storage key')
  }

  if (isR2Configured()) {
    const client = getR2Client()
    await client.send(
      new PutObjectCommand({
        Bucket: process.env.R2_BUCKET_NAME!,
        Key: normalizedKey,
        Body: body,
        ContentType: contentType,
        CacheControl: 'public, max-age=31536000, immutable',
      })
    )
    const baseUrl = process.env.R2_PUBLIC_URL!.replace(/\/+$/, '')
    return `${baseUrl}/${normalizedKey}`
  }

  // Local dev fallback: write under public/previews so Next.js serves it at /previews/...
  // On read-only serverless hosts (e.g. Vercel without R2), fall back to a data URI for small assets.
  try {
    const baseDir = path.resolve(process.cwd(), 'public', 'previews')
    const localPath = path.resolve(baseDir, normalizedKey)
    if (!localPath.startsWith(`${baseDir}${path.sep}`)) {
      throw new Error('Invalid storage path')
    }
    await fs.mkdir(path.dirname(localPath), { recursive: true })
    await fs.writeFile(localPath, body)
    return `/previews/${normalizedKey}`
  } catch {
    return `data:${contentType};base64,${body.toString('base64')}`
  }
}
