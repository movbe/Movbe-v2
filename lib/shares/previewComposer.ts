import { execFile } from 'child_process'
import fs from 'fs/promises'
import os from 'os'
import path from 'path'
import { promisify } from 'util'

import { getFfmpegPath } from '@/lib/shares/ffmpegBinary'

const execFileAsync = promisify(execFile)

const MAX_WHATSAPP_BYTES = 300 * 1024 // 300 KB hard compatibility target
const BASE_SIZE = 480
const BASE_FPS = 12
const POSTER_ANIMATION_SEC = 6
const MIN_CLIP_SEC = 3
/** Link previews (GIF/WebP/MP4 under 300 KB) stay short whatever clip length is picked */
const MAX_CLIP_SEC = 15
/** Size of the round face bubble images (mask, ring, avatar) */
const BUBBLE_PX = 360

export interface ComposedAssetsBuffers {
  webp: Buffer | null
  mp4: Buffer | null
  gif: Buffer | null
  jpgWaveform: Buffer | null
  /**
   * Full-quality clip to send as a file (WhatsApp video bubble): the real fragment with
   * its original sound, ducked under the sharer's voice. Only for Movbe-hosted videos.
   */
  shareVideo: Buffer | null
  /** Round face image (PNG with transparency) from the photo or the camera's first frame */
  avatar: Buffer | null
  /** The sharer's camera recording, square and silent, for the preview page bubble */
  cameraVideo: Buffer | null
  sizes: {
    webp: number
    mp4: number
    gif: number
    jpgWaveform: number
    shareVideo: number
  }
  usedFfmpeg: boolean
  /** True when the preview was cut from the real video fragment (C2), not the thumbnail */
  usedSourceClip: boolean
}

/** What appears in the round bubble over the clip */
export type BubbleKind = 'photo' | 'camera'

export interface BubbleSource {
  kind: BubbleKind
  buffer: Buffer
  /** File extension of `buffer` (jpg, png, webm, mp4...) */
  ext: string
}

interface BubbleFiles {
  kind: BubbleKind
  /** Camera recording (camera) */
  cameraPath: string | null
  /** Round PNG of the face (both kinds) */
  avatarPath: string
  maskPath: string
  ringPath: string
}

export interface SourceVideoClip {
  /** Direct video file URL (only for videos Movbe hosts — never third-party bytes) */
  url: string
  start: number
  end: number
}

async function runFfmpeg(args: string[], timeoutMs = 30_000): Promise<void> {
  const bin = await getFfmpegPath()
  await execFileAsync(bin, ['-y', '-hide_banner', '-loglevel', 'error', ...args], {
    timeout: timeoutMs,
    maxBuffer: 10 * 1024 * 1024,
    windowsHide: true,
  })
}

async function readNonEmpty(filePath: string): Promise<Buffer> {
  const buf = await fs.readFile(filePath)
  if (buf.length < 512) throw new Error(`ffmpeg produced an empty file: ${filePath}`)
  return buf
}

/**
 * Runs encoder variants from best to smallest quality until one fits under 300 KB.
 * Returns the last attempt even if still over budget.
 */
async function encodeUnderBudget(outPath: string, variants: string[][]): Promise<Buffer> {
  let buf: Buffer | null = null
  for (const args of variants) {
    await runFfmpeg([...args, outPath])
    buf = await readNonEmpty(outPath)
    if (buf.length <= MAX_WHATSAPP_BYTES) return buf
  }
  return buf as Buffer
}

/**
 * Downloads the official thumbnail (or generates a solid poster) normalized to 600x600 JPEG.
 */
async function prepareBasePoster(thumbnailUrl: string | null, workDir: string): Promise<string> {
  const normalizedPath = path.join(workDir, 'base_600.jpg')

  if (thumbnailUrl) {
    try {
      const res = await fetch(thumbnailUrl, { signal: AbortSignal.timeout(5000) })
      if (res.ok) {
        const rawPath = path.join(workDir, 'raw_thumb')
        await fs.writeFile(rawPath, Buffer.from(await res.arrayBuffer()))
        await runFfmpeg([
          '-i',
          rawPath,
          '-vf',
          'scale=600:600:force_original_aspect_ratio=increase,crop=600:600',
          '-frames:v',
          '1',
          '-q:v',
          '4',
          normalizedPath,
        ])
        return normalizedPath
      }
    } catch {
      // Fallback below
    }
  }

  await runFfmpeg([
    '-f',
    'lavfi',
    '-i',
    'color=c=#0f172a:s=600x600:d=1',
    '-frames:v',
    '1',
    normalizedPath,
  ])
  return normalizedPath
}

/**
 * C2: cuts the sharer-selected fragment from a Movbe-hosted video into a square,
 * silent base clip. Uses input seeking so only the needed byte ranges are fetched.
 */
async function extractSourceClip(clip: SourceVideoClip, outPath: string): Promise<number> {
  const start = Math.max(0, clip.start)
  const length = Math.min(Math.max(clip.end - start, MIN_CLIP_SEC), MAX_CLIP_SEC)
  await runFfmpeg(
    [
      '-rw_timeout',
      '15000000',
      '-ss',
      start.toFixed(2),
      '-t',
      length.toFixed(2),
      '-i',
      clip.url,
      '-an',
      '-vf',
      `fps=${BASE_FPS},scale=${BASE_SIZE}:${BASE_SIZE}:force_original_aspect_ratio=increase,crop=${BASE_SIZE}:${BASE_SIZE},format=yuv420p`,
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-crf',
      '20',
      outPath,
    ],
    45_000
  )
  await readNonEmpty(outPath)
  return length
}

/**
 * Upper bound for the shareable clip. Phones download it straight from storage (R2), so the
 * 4.5 MB function response limit doesn't apply; 16 MB is WhatsApp's limit for a video.
 */
export const MAX_SHARE_VIDEO_BYTES = 16 * 1024 * 1024
const MAX_SHARE_VIDEO_SEC = 30
/** Original sound level while the sharer is talking (1 = unchanged). */
const ORIGINAL_DUCK_LEVEL = 0.25
/** Voice level in the mix (1 = as recorded). */
const VOICE_GAIN = 1.1
/** Seconds the original takes to come back to full volume after the voice ends. */
const FADE_BACK_SEC = 0.6

/**
 * Length of the shareable clip: the selected fragment, extended (by letting the source
 * keep playing) when the voice note is longer, so the voice is never cut off.
 */
export function shareVideoLength(clip: SourceVideoClip, voiceSec: number): number {
  const fragment = Math.max(clip.end - Math.max(0, clip.start), MIN_CLIP_SEC)
  return Math.min(Math.max(fragment, voiceSec), MAX_SHARE_VIDEO_SEC)
}

/**
 * ffmpeg filtergraph mixing the source's original sound (input 0) with the sharer's
 * voice (input 1). The original is lowered while the voice plays and returns to full
 * volume afterwards. Uses only filters available in ffmpeg 4.1 (the bundled binary).
 */
export function buildShareAudioMix(voiceSec: number, lengthSec: number): string {
  const len = lengthSec.toFixed(2)
  const voice = voiceSec.toFixed(2)
  // The original fades back to full volume over FADE_BACK_SEC instead of jumping
  const back = (voiceSec + FADE_BACK_SEC).toFixed(2)
  const duck =
    `if(lt(t,${voice}),${ORIGINAL_DUCK_LEVEL},` +
    `if(lt(t,${back}),${ORIGINAL_DUCK_LEVEL}+(1-${ORIGINAL_DUCK_LEVEL})*(t-${voice})/${FADE_BACK_SEC},1))`
  const fmt = 'aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo'
  return [
    `[0:a]${fmt},apad,atrim=0:${len},asetpts=PTS-STARTPTS,volume='${duck}':eval=frame[orig]`,
    `[1:a]${fmt},volume=${VOICE_GAIN},apad,atrim=0:${len},asetpts=PTS-STARTPTS[voice]`,
    // amix halves each input; both are padded to the same length, so doubling restores levels.
    // The limiter only catches rare peaks (it used to squash a ~3x boosted voice constantly,
    // which pumped and distorted it).
    `[orig][voice]amix=inputs=2:duration=longest:dropout_transition=0,volume=2,alimiter=limit=0.97:attack=5:release=50[aout]`,
  ].join(';')
}

/** Scales the source video to at most `long` px on its long side, keeping its shape */
function scaleSource(long: number): string {
  return `scale='if(gte(iw,ih),min(${long},iw),-2)':'if(gte(iw,ih),-2,min(${long},ih))',setsar=1,fps=30,format=yuv420p`
}

/** Square crop of the middle of a picture or video, for the round bubble */
const BUBBLE_CROP = `scale=${BUBBLE_PX}:${BUBBLE_PX}:force_original_aspect_ratio=increase,crop=${BUBBLE_PX}:${BUBBLE_PX}`

/**
 * ffmpeg video filtergraph for the shareable clip, ending in [vout]. Input 0 is the source
 * video. With a bubble, the face goes in the bottom-left corner at 30% of the short side:
 * - photo: input 2 is the round PNG, shown for the whole clip
 * - camera: input 2 is the recording, cut round with the mask (3) and ring (4); it shows
 *   while the sharer speaks and disappears when the recording ends
 * Uses only filters available in ffmpeg 4.1 (the bundled binary).
 */
export function buildShareVideoGraph(long: number, bubble: BubbleKind | null): string {
  const base = `[0:v]${scaleSource(long)}`
  if (!bubble) return `${base}[vout]`
  const face =
    bubble === 'photo'
      ? '[2:v]format=rgba[bub0]'
      : `[2:v]setpts=PTS-STARTPTS,fps=30,${BUBBLE_CROP},format=yuva420p[cam];` +
        '[3:v]format=gray[mask];[cam][mask]alphamerge,format=rgba[round];' +
        '[round][4:v]overlay=shortest=1[bub0]'
  const size = "'trunc(min(main_w,main_h)*0.3/2)*2'"
  return [
    `${base}[base]`,
    face,
    `[bub0][base]scale2ref=w=${size}:h=${size}[bub][base2]`,
    "[base2][bub]overlay=x='trunc(min(W,H)*0.04)':y='H-h-trunc(min(W,H)*0.04)':eof_action=pass,format=yuv420p[vout]",
  ].join(';')
}

/** ffmpeg input arguments for the bubble (inputs 2+ of the share video) */
function bubbleInputs(bubble: BubbleFiles | null): string[] {
  if (!bubble) return []
  if (bubble.kind === 'photo') return ['-loop', '1', '-framerate', '30', '-i', bubble.avatarPath]
  return [
    '-i',
    bubble.cameraPath!,
    '-loop',
    '1',
    '-i',
    bubble.maskPath,
    '-loop',
    '1',
    '-i',
    bubble.ringPath,
  ]
}

/** Builds the round mask and the white ring once per share */
async function makeBubbleMasks(workDir: string): Promise<{ maskPath: string; ringPath: string }> {
  const maskPath = path.join(workDir, 'bubble_mask.png')
  const ringPath = path.join(workDir, 'bubble_ring.png')
  const dist = 'hypot(X-W/2,Y-H/2)'
  const size = `s=${BUBBLE_PX}x${BUBBLE_PX}`
  await Promise.all([
    runFfmpeg([
      '-f',
      'lavfi',
      '-i',
      `color=c=black:${size},format=gray,geq=lum='if(gt(${dist},W/2-1),0,255)'`,
      '-frames:v',
      '1',
      maskPath,
    ]),
    runFfmpeg([
      '-f',
      'lavfi',
      '-i',
      `color=c=white:${size},format=rgba,geq=r=255:g=255:b=255:a='if(gt(${dist},W/2-1),0,if(gt(${dist},W/2-W/28),255,0))'`,
      '-frames:v',
      '1',
      ringPath,
    ]),
  ])
  return { maskPath, ringPath }
}

/**
 * Prepares the bubble: the round face PNG (from the photo, or the camera's first frame)
 * and, for the camera, a small silent MP4 every browser can play (iPhones record MP4,
 * others WebM).
 */
async function prepareBubble(
  source: BubbleSource,
  workDir: string
): Promise<{ files: BubbleFiles; cameraVideo: Buffer | null }> {
  const inPath = path.join(workDir, `bubble_in.${source.ext}`)
  await fs.writeFile(inPath, source.buffer)
  const { maskPath, ringPath } = await makeBubbleMasks(workDir)
  const avatarPath = path.join(workDir, 'bubble_avatar.png')
  const cameraMp4Path = path.join(workDir, 'bubble_camera.mp4')

  await Promise.all([
    runFfmpeg([
      '-i',
      inPath,
      '-i',
      maskPath,
      '-i',
      ringPath,
      '-filter_complex',
      `[0:v]${BUBBLE_CROP},format=yuva420p[c];[1:v]format=gray[m];[c][m]alphamerge,format=rgba[r];[r][2:v]overlay`,
      '-frames:v',
      '1',
      avatarPath,
    ]),
    source.kind === 'camera'
      ? runFfmpeg(
          [
            '-i',
            inPath,
            '-an',
            '-vf',
            `${BUBBLE_CROP},fps=24,format=yuv420p`,
            '-c:v',
            'libx264',
            '-preset',
            'veryfast',
            '-crf',
            '30',
            '-movflags',
            '+faststart',
            cameraMp4Path,
          ],
          45_000
        )
      : Promise.resolve(),
  ])

  return {
    files: {
      kind: source.kind,
      cameraPath: source.kind === 'camera' ? inPath : null,
      avatarPath,
      maskPath,
      ringPath,
    },
    cameraVideo: source.kind === 'camera' ? await readNonEmpty(cameraMp4Path) : null,
  }
}

/** Puts the round face over the link preview picture, above the waveform bar */
async function addBubbleToPoster(posterPath: string, avatarPath: string, outPath: string) {
  await runFfmpeg([
    '-i',
    posterPath,
    '-i',
    avatarPath,
    '-filter_complex',
    '[1:v]scale=150:150[a];[0:v][a]overlay=20:296',
    '-frames:v',
    '1',
    '-q:v',
    '4',
    outPath,
  ])
  return outPath
}

/**
 * Takes the sound out of the sharer's camera recording, to use as the voice note.
 * Copies the audio as it is when possible; otherwise re-encodes it.
 */
export async function extractCameraAudio(
  video: Buffer,
  videoExt: string
): Promise<{ buffer: Buffer; ext: string }> {
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'movbe-cam-'))
  try {
    const inPath = path.join(workDir, `in.${videoExt}`)
    await fs.writeFile(inPath, video)
    // WebM recordings carry Opus, MP4 ones (iPhone) carry AAC
    const ext = videoExt === 'mp4' ? 'm4a' : 'webm'
    const outPath = path.join(workDir, `voice.${ext}`)
    try {
      await runFfmpeg(['-i', inPath, '-vn', '-c:a', 'copy', outPath])
      return { buffer: await readNonEmpty(outPath), ext }
    } catch {
      const m4aPath = path.join(workDir, 'voice_aac.m4a')
      await runFfmpeg(['-i', inPath, '-vn', '-c:a', 'aac', '-b:a', '96k', m4aPath])
      return { buffer: await readNonEmpty(m4aPath), ext: 'm4a' }
    }
  } finally {
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => {})
  }
}

/**
 * Cuts the selected fragment of a Movbe-hosted video with its original sound and mixes the
 * sharer's voice over it. Keeps the source aspect ratio (long side <= 720 px). Falls back
 * to voice-only audio when the source has no sound track. Adds the face bubble if given.
 */
async function generateShareVideo(
  clip: SourceVideoClip,
  audioPath: string,
  voiceSec: number,
  outPath: string,
  bubble: BubbleFiles | null
): Promise<Buffer> {
  const start = Math.max(0, clip.start)
  const length = shareVideoLength(clip, voiceSec)

  const input = [
    '-rw_timeout',
    '15000000',
    '-ss',
    start.toFixed(2),
    '-t',
    length.toFixed(2),
    '-i',
    clip.url,
    '-i',
    audioPath,
    ...bubbleInputs(bubble),
  ]
  const encode = (crf: string) => [
    '-t',
    length.toFixed(2),
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    crf,
    '-c:a',
    'aac',
    '-b:a',
    '128k',
    '-movflags',
    '+faststart',
  ]
  const withOriginal = (long: number, crf: string) => [
    ...input,
    '-filter_complex',
    `${buildShareVideoGraph(long, bubble?.kind ?? null)};${buildShareAudioMix(voiceSec, length)}`,
    '-map',
    '[vout]',
    '-map',
    '[aout]',
    ...encode(crf),
  ]
  const voiceOnly = (long: number, crf: string) => [
    ...input,
    '-filter_complex',
    buildShareVideoGraph(long, bubble?.kind ?? null),
    '-map',
    '[vout]',
    '-map',
    '1:a:0',
    ...encode(crf),
  ]

  const variants = (build: typeof withOriginal) => [
    build(720, '26'),
    build(540, '30'),
    build(480, '34'),
  ]

  let buf: Buffer | null = null
  for (const build of [withOriginal, voiceOnly]) {
    try {
      for (const args of variants(build)) {
        await runFfmpeg([...args, outPath], 60_000)
        buf = await readNonEmpty(outPath)
        if (buf.length <= MAX_SHARE_VIDEO_BYTES) return buf
      }
      break
    } catch (err) {
      // Most likely a source without an audio stream: retry mixing the voice only
      // eslint-disable-next-line no-console
      console.warn('[movbe] Share video with original sound failed, retrying voice-only:', err)
    }
  }
  if (!buf || buf.length > MAX_SHARE_VIDEO_BYTES) {
    throw new Error('Share video could not be generated within the size limit')
  }
  return buf
}

/**
 * Third-party videos: a slow zoom over the official thumbnail, so the
 * "animated" outputs actually move without touching the original video bytes.
 */
async function animatePoster(posterPath: string, outPath: string): Promise<number> {
  const frames = POSTER_ANIMATION_SEC * BASE_FPS
  await runFfmpeg([
    '-i',
    posterPath,
    '-vf',
    `scale=1200:1200,zoompan=z='min(zoom+0.0015,1.12)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${BASE_SIZE}x${BASE_SIZE}:fps=${BASE_FPS},format=yuv420p`,
    '-frames:v',
    String(frames),
    '-c:v',
    'libx264',
    '-preset',
    'ultrafast',
    '-crf',
    '20',
    outPath,
  ])
  await readNonEmpty(outPath)
  return POSTER_ANIMATION_SEC
}

/** MP4 H.264 + AAC: base video looped under the full sharer voice note. */
function generateMp4(basePath: string, audioPath: string, durationSec: number, outPath: string) {
  const dur = String(Math.min(Math.max(durationSec, 2), MAX_CLIP_SEC))
  const variant = (size: number, crf: string) => [
    '-stream_loop',
    '-1',
    '-i',
    basePath,
    '-i',
    audioPath,
    '-map',
    '0:v:0',
    '-map',
    '1:a:0',
    '-t',
    dur,
    '-vf',
    `scale=${size}:${size},format=yuv420p`,
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    crf,
    '-c:a',
    'aac',
    '-b:a',
    '32k',
    '-movflags',
    '+faststart',
    '-shortest',
  ]
  return encodeUnderBudget(outPath, [variant(480, '30'), variant(360, '34'), variant(240, '38')])
}

/** Animated GIF (no audio) — WhatsApp legacy / universal fallback. */
function generateGif(basePath: string, baseLenSec: number, outPath: string) {
  const variant = (maxSec: number, fps: number, size: number, colors: number, dither: string) => [
    '-t',
    String(Math.min(baseLenSec, maxSec)),
    '-i',
    basePath,
    '-vf',
    `fps=${fps},scale=${size}:${size}:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=${colors}:stats_mode=diff[p];[s1][p]paletteuse=dither=${dither}`,
    '-loop',
    '0',
  ]
  // GIF compresses real-world motion poorly; the last variant stays <300 KB even for pure noise
  return encodeUnderBudget(outPath, [
    variant(6, 8, 360, 64, 'bayer:bayer_scale=3'),
    variant(5, 6, 280, 48, 'none'),
    variant(3, 4, 200, 24, 'none'),
  ])
}

/** Animated WebP (no audio: the WebP container cannot carry sound). */
function generateWebp(basePath: string, baseLenSec: number, outPath: string) {
  const dur = String(Math.min(baseLenSec, 6))
  const variant = (size: number, fps: number, q: string) => [
    '-t',
    dur,
    '-i',
    basePath,
    '-vf',
    `fps=${fps},scale=${size}:${size}`,
    '-an',
    '-c:v',
    'libwebp',
    '-lossless',
    '0',
    '-q:v',
    q,
    '-loop',
    '0',
  ]
  return encodeUnderBudget(outPath, [
    variant(360, 8, '50'),
    variant(300, 6, '35'),
    variant(240, 5, '25'),
  ])
}

/**
 * Proposal P11: JPG + visible audio waveform overlay (< 90 KB universal fallback).
 */
async function generateJpgWithWaveform(
  posterPath: string,
  audioPath: string,
  outPath: string
): Promise<Buffer> {
  const wavePath = path.join(path.dirname(outPath), 'wave.png')
  try {
    await runFfmpeg([
      '-i',
      audioPath,
      '-filter_complex',
      'aformat=channel_layouts=mono,showwavespic=s=560x100:colors=#22d3ee|#3b82f6',
      '-frames:v',
      '1',
      wavePath,
    ])

    await runFfmpeg([
      '-i',
      posterPath,
      '-i',
      wavePath,
      '-filter_complex',
      '[0:v]drawbox=x=0:y=460:w=600:h=140:color=black@0.65:t=fill[bg];[bg][1:v]overlay=20:480',
      '-frames:v',
      '1',
      '-q:v',
      '5',
      outPath,
    ])
  } catch {
    // Fallback if audio has no decodable waveform
    await fs.copyFile(posterPath, outPath)
  }
  return fs.readFile(outPath)
}

/**
 * Cuts the sharer's voice note to the plan's maximum length (stream copy, no re-encode).
 * Returns the original buffer if ffmpeg is unavailable or the note is already short enough.
 */
export async function trimAudio(
  audioBuffer: Buffer,
  audioExt: string,
  maxSeconds: number
): Promise<Buffer> {
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'movbe-trim-'))
  try {
    const inPath = path.join(workDir, `in.${audioExt}`)
    const outPath = path.join(workDir, `out.${audioExt}`)
    await fs.writeFile(inPath, audioBuffer)
    await runFfmpeg(['-i', inPath, '-t', String(maxSeconds), '-c', 'copy', outPath])
    const trimmed = await readNonEmpty(outPath)
    return trimmed.length < audioBuffer.length ? trimmed : audioBuffer
  } catch {
    return audioBuffer
  } finally {
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => {})
  }
}

/**
 * Component C3 + P11: generates 4 canonical preview formats.
 * With `sourceVideo` (Movbe-hosted videos only) the previews are cut from the selected
 * fragment (C2); otherwise they animate the official thumbnail.
 */
export async function composeCanonicalPreviews(params: {
  thumbnailUrl: string | null
  audioBuffer: Buffer
  audioExt?: string
  durationSec?: number
  sourceVideo?: SourceVideoClip | null
  /** Also build the playable share video (default true when a source clip is available) */
  shareVideo?: boolean
  /** The sharer's photo or camera recording, shown in a round bubble */
  bubble?: BubbleSource | null
}): Promise<ComposedAssetsBuffers> {
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'movbe-c3-'))
  const audioExt = params.audioExt || 'webm'
  const durationSec = params.durationSec ?? 8

  try {
    const audioPath = path.join(workDir, `sharer_audio.${audioExt}`)
    await fs.writeFile(audioPath, params.audioBuffer)

    const basePath = path.join(workDir, 'base.mp4')
    let posterPath: string
    let baseLenSec: number
    let usedSourceClip = false

    if (params.sourceVideo) {
      try {
        baseLenSec = await extractSourceClip(params.sourceVideo, basePath)
        posterPath = path.join(workDir, 'clip_poster.jpg')
        await runFfmpeg([
          '-i',
          basePath,
          '-frames:v',
          '1',
          '-vf',
          'scale=600:600',
          '-q:v',
          '4',
          posterPath,
        ])
        usedSourceClip = true
      } catch (err) {
        // eslint-disable-next-line no-console
        console.warn('[movbe] Source clip extraction failed, using thumbnail:', err)
        posterPath = await prepareBasePoster(params.thumbnailUrl, workDir)
        baseLenSec = await animatePoster(posterPath, basePath)
      }
    } else {
      posterPath = await prepareBasePoster(params.thumbnailUrl, workDir)
      baseLenSec = await animatePoster(posterPath, basePath)
    }

    // A broken photo or recording shouldn't sink the whole share: go on without the bubble
    const bubble = params.bubble
      ? await prepareBubble(params.bubble, workDir).catch(err => {
          // eslint-disable-next-line no-console
          console.warn('[movbe] Face bubble failed, continuing without it:', err)
          return null
        })
      : null
    const avatar = bubble ? await fs.readFile(bubble.files.avatarPath) : null
    const wavePoster = bubble
      ? await addBubbleToPoster(
          posterPath,
          bubble.files.avatarPath,
          path.join(workDir, 'poster_face.jpg')
        ).catch(() => posterPath)
      : posterPath

    const sourceVideo = usedSourceClip && params.shareVideo !== false ? params.sourceVideo : null
    const [webp, mp4, gif, jpgWaveform, shareVideo] = await Promise.all([
      generateWebp(basePath, baseLenSec, path.join(workDir, 'preview.webp')),
      generateMp4(basePath, audioPath, durationSec, path.join(workDir, 'preview.mp4')),
      generateGif(basePath, baseLenSec, path.join(workDir, 'preview.gif')),
      generateJpgWithWaveform(wavePoster, audioPath, path.join(workDir, 'preview_waveform.jpg')),
      sourceVideo
        ? generateShareVideo(
            sourceVideo,
            audioPath,
            durationSec,
            path.join(workDir, 'share.mp4'),
            bubble?.files ?? null
          ).catch(err => {
            // eslint-disable-next-line no-console
            console.warn('[movbe] Share video generation failed:', err)
            return null
          })
        : Promise.resolve(null),
    ])

    return {
      webp,
      mp4,
      gif,
      jpgWaveform,
      shareVideo,
      avatar,
      cameraVideo: bubble?.cameraVideo ?? null,
      sizes: {
        webp: webp.length,
        mp4: mp4.length,
        gif: gif.length,
        jpgWaveform: jpgWaveform.length,
        shareVideo: shareVideo?.length ?? 0,
      },
      usedFfmpeg: true,
      usedSourceClip,
    }
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[movbe] ffmpeg composition failed, serving thumbnail-only preview:', err)
    // Graceful fallback: fetch the official thumbnail so /p/[shortId] still has an og:image.
    let thumbBuf: Buffer | null = null
    if (params.thumbnailUrl) {
      try {
        const res = await fetch(params.thumbnailUrl, { signal: AbortSignal.timeout(5000) })
        if (res.ok) {
          thumbBuf = Buffer.from(await res.arrayBuffer())
        }
      } catch {
        // ignore
      }
    }

    return {
      webp: null,
      mp4: null,
      gif: null,
      jpgWaveform: thumbBuf,
      shareVideo: null,
      avatar: null,
      cameraVideo: null,
      sizes: {
        webp: 0,
        mp4: 0,
        gif: 0,
        jpgWaveform: thumbBuf?.length ?? 0,
        shareVideo: 0,
      },
      usedFfmpeg: false,
      usedSourceClip: false,
    }
  } finally {
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => {})
  }
}
