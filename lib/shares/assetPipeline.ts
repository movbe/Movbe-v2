import { customAlphabet } from 'nanoid'

import {
  composeCanonicalPreviews,
  trimAudio,
  type BubbleSource,
  type SourceVideoClip,
} from '@/lib/shares/previewComposer'
import type { ShareAssets } from '@/lib/shares/shareStore'
import { transcribeAudioNote } from '@/lib/shares/transcriber'
import { uploadPreviewAsset } from '@/lib/storage/r2'

const AUDIO_CONTENT_TYPES: Record<string, string> = {
  webm: 'audio/webm',
  m4a: 'audio/mp4',
  ogg: 'audio/ogg',
  wav: 'audio/wav',
  mp3: 'audio/mpeg',
}

/** Unguessable asset key suffix, so knowing a shortId never reveals asset URLs (P9). */
const assetSuffix = customAlphabet('abcdefghijklmnopqrstuvwxyz0123456789', 16)

export function audioExtFromMime(mime: string): string {
  if (mime.includes('mp4') || mime.includes('m4a')) return 'm4a'
  if (mime.includes('ogg')) return 'ogg'
  if (mime.includes('wav')) return 'wav'
  if (mime.includes('mpeg') || mime.includes('mp3')) return 'mp3'
  return 'webm'
}

export interface BuiltPreviewAssets {
  audioUrl: string
  assets: ShareAssets
  sizes: { webp: number; mp4: number; gif: number; jpgWaveform: number; shareVideo: number }
  usedFfmpeg: boolean
  usedSourceClip: boolean
  transcript: string | null
}

/**
 * Uploads the sharer's voice note, composes the 4 canonical preview formats (C3 + P11),
 * and transcribes the note — shared by share creation and P3 recipient variants.
 */
export async function buildPreviewAssets(params: {
  /** Human-readable key prefix, e.g. the shortId */
  keyPrefix: string
  thumbnailUrl: string | null
  sourceVideo: SourceVideoClip | null
  audioBuffer: Buffer
  audioExt: string
  durationSec: number
  /** Plan limit: the stored voice note is cut to this length */
  maxAudioSeconds: number
  /** Build the playable video file (off for expiring/view-limited shares: a file never expires) */
  shareVideo?: boolean
  /** Photo or camera recording shown in a round bubble */
  bubble?: BubbleSource | null
}): Promise<BuiltPreviewAssets> {
  const key = `${params.keyPrefix}-${assetSuffix()}`
  const audioBuffer = await trimAudio(params.audioBuffer, params.audioExt, params.maxAudioSeconds)

  const [audioUrl, composed, transcript] = await Promise.all([
    uploadPreviewAsset(
      `audio/${key}.${params.audioExt}`,
      audioBuffer,
      AUDIO_CONTENT_TYPES[params.audioExt] ?? 'application/octet-stream'
    ),
    composeCanonicalPreviews({
      thumbnailUrl: params.thumbnailUrl,
      audioBuffer,
      audioExt: params.audioExt,
      durationSec: Math.min(params.durationSec, params.maxAudioSeconds),
      sourceVideo: params.sourceVideo,
      shareVideo: params.shareVideo ?? true,
      bubble: params.bubble ?? null,
    }),
    transcribeAudioNote(audioBuffer, params.audioExt),
  ])

  const [webp, mp4, gif, jpgWaveform, shareVideo, avatar, cameraVideo] = await Promise.all([
    composed.webp
      ? uploadPreviewAsset(`previews/${key}.webp`, composed.webp, 'image/webp')
      : Promise.resolve(undefined),
    composed.mp4
      ? uploadPreviewAsset(`previews/${key}.mp4`, composed.mp4, 'video/mp4')
      : Promise.resolve(undefined),
    composed.gif
      ? uploadPreviewAsset(`previews/${key}.gif`, composed.gif, 'image/gif')
      : Promise.resolve(undefined),
    composed.jpgWaveform
      ? uploadPreviewAsset(`previews/${key}_wave.jpg`, composed.jpgWaveform, 'image/jpeg')
      : Promise.resolve(params.thumbnailUrl ?? undefined),
    composed.shareVideo
      ? uploadPreviewAsset(`previews/${key}_share.mp4`, composed.shareVideo, 'video/mp4')
      : Promise.resolve(undefined),
    composed.avatar
      ? uploadPreviewAsset(`previews/${key}_face.png`, composed.avatar, 'image/png')
      : Promise.resolve(undefined),
    composed.cameraVideo
      ? uploadPreviewAsset(`previews/${key}_face.mp4`, composed.cameraVideo, 'video/mp4')
      : Promise.resolve(undefined),
  ])

  return {
    audioUrl,
    assets: {
      webp,
      mp4,
      gif,
      jpgWaveform,
      ...(shareVideo ? { shareVideo } : {}),
      ...(avatar ? { avatar } : {}),
      ...(cameraVideo ? { cameraVideo } : {}),
    },
    sizes: composed.sizes,
    usedFfmpeg: composed.usedFfmpeg,
    usedSourceClip: composed.usedSourceClip,
    transcript,
  }
}
