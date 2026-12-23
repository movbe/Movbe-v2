'use client'

import { Camera, ImagePlus, RotateCcw, Square, Video, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { MAX_CAMERA_UPLOAD_BYTES } from '@/lib/shares/validation'

/** Side of the square photo sent to the server: plenty for a bubble, ~50 KB */
const PHOTO_PX = 512

/** Center-crops a picked photo to a small square JPEG, so uploads stay tiny */
async function squarePhoto(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const side = Math.min(img.naturalWidth, img.naturalHeight)
    const canvas = document.createElement('canvas')
    canvas.width = PHOTO_PX
    canvas.height = PHOTO_PX
    canvas
      .getContext('2d')!
      .drawImage(
        img,
        (img.naturalWidth - side) / 2,
        (img.naturalHeight - side) / 2,
        side,
        side,
        0,
        0,
        PHOTO_PX,
        PHOTO_PX
      )
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(b => (b ? resolve(b) : reject(new Error('encode'))), 'image/jpeg', 0.88)
    )
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function PhotoPicker({ onChange }: { onChange: (photo: Blob | null) => void }) {
  const { t } = useTranslation()
  const inputRef = useRef<HTMLInputElement>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  const pick = async (file: File | undefined) => {
    if (!file) return
    setError(false)
    try {
      const blob = await squarePhoto(file)
      setPreviewUrl(URL.createObjectURL(blob))
      onChange(blob)
    } catch {
      setError(true)
    }
  }

  const remove = () => {
    setPreviewUrl(null)
    onChange(null)
    if (inputRef.current) inputRef.current.value = ''
  }

  return (
    <div className='flex items-center gap-3 rounded-xl border border-border bg-muted/30 p-4'>
      {previewUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={previewUrl}
          alt=''
          className='h-16 w-16 shrink-0 rounded-full border-2 border-background object-cover shadow'
        />
      ) : (
        <span className='flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground'>
          <ImagePlus className='h-6 w-6' />
        </span>
      )}
      <div className='min-w-0 flex-1 space-y-1.5'>
        <p className='text-xs text-muted-foreground'>{t('share.face.photoHint')}</p>
        {error && <p className='text-xs text-destructive'>{t('share.face.photoError')}</p>}
        <div className='flex flex-wrap gap-2'>
          <Button
            type='button'
            size='sm'
            variant='secondary'
            onClick={() => inputRef.current?.click()}
          >
            <ImagePlus className='h-4 w-4 mr-1.5' />
            {previewUrl ? t('share.face.changePhoto') : t('share.face.choosePhoto')}
          </Button>
          {previewUrl && (
            <Button type='button' size='sm' variant='ghost' onClick={remove}>
              <X className='h-4 w-4 mr-1.5' />
              {t('share.face.removePhoto')}
            </Button>
          )}
        </div>
      </div>
      <input
        ref={inputRef}
        type='file'
        accept='image/*'
        className='hidden'
        onChange={e => pick(e.target.files?.[0])}
      />
    </div>
  )
}

const CAMERA_MIME_TYPES = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
  // iPhone / Safari
  'video/mp4',
]

/**
 * Loom-style recording: the sharer's face and voice together. The sound becomes the voice
 * note and the picture the round bubble over the clip.
 */
export function CameraRecorder({
  maxSeconds,
  active,
  onRecorded,
}: {
  maxSeconds: number
  /** False while another option is picked: the camera is switched off */
  active: boolean
  onRecorded: (video: Blob | null, durationSec: number) => void
}) {
  const { t } = useTranslation()
  const liveRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const secondsRef = useRef(0)
  const [cameraOn, setCameraOn] = useState(false)
  const [recording, setRecording] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [videoUrl, setVideoUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const stopTracks = () => {
    streamRef.current?.getTracks().forEach(track => track.stop())
    streamRef.current = null
    setCameraOn(false)
  }

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
      streamRef.current?.getTracks().forEach(track => track.stop())
    }
  }, [])

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl)
    }
  }, [videoUrl])

  useEffect(() => {
    if (active) return
    if (recorderRef.current?.state === 'recording') {
      // Keep nothing half-recorded: drop it and switch the camera off
      recorderRef.current.onstop = null
      recorderRef.current.stop()
      if (timerRef.current) clearInterval(timerRef.current)
      timerRef.current = null
      setRecording(false)
      setSeconds(0)
    }
    streamRef.current?.getTracks().forEach(track => track.stop())
    streamRef.current = null
    setCameraOn(false)
  }, [active])

  const turnOn = async () => {
    setError(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 480 } },
        // Plain microphone signal, as in the voice recorder (call processing warbles it)
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          channelCount: 1,
        },
      })
      streamRef.current = stream
      setCameraOn(true)
    } catch {
      setError(t('share.face.cameraError'))
    }
  }

  // The <video> only exists once the camera is on
  useEffect(() => {
    if (cameraOn && liveRef.current && streamRef.current) {
      liveRef.current.srcObject = streamRef.current
    }
  }, [cameraOn])

  const stop = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop()
    }
    setRecording(false)
  }

  const start = () => {
    const stream = streamRef.current
    if (!stream) return
    const mimeType = CAMERA_MIME_TYPES.find(type => MediaRecorder.isTypeSupported(type))
    const recorder = new MediaRecorder(stream, {
      ...(mimeType ? { mimeType } : {}),
      // ~2.5 MB for 30 s: the upload must stay under the server's 4 MB limit
      videoBitsPerSecond: 600_000,
      audioBitsPerSecond: 64_000,
    })
    const chunks: BlobPart[] = []
    recorder.ondataavailable = e => {
      if (e.data.size > 0) chunks.push(e.data)
    }
    recorder.onstop = () => {
      stopTracks()
      const blob = new Blob(chunks, {
        type: (recorder.mimeType || mimeType || 'video/webm').split(';')[0],
      })
      if (blob.size > MAX_CAMERA_UPLOAD_BYTES) {
        setError(t('share.face.cameraTooLarge'))
        onRecorded(null, 0)
        return
      }
      setVideoUrl(URL.createObjectURL(blob))
      onRecorded(blob, Math.max(1, secondsRef.current))
    }
    secondsRef.current = 0
    setSeconds(0)
    recorder.start(250)
    recorderRef.current = recorder
    setRecording(true)
    timerRef.current = setInterval(() => {
      secondsRef.current += 1
      setSeconds(secondsRef.current)
      if (secondsRef.current >= maxSeconds) stop()
    }, 1000)
  }

  const redo = () => {
    setVideoUrl(null)
    setSeconds(0)
    onRecorded(null, 0)
    turnOn()
  }

  return (
    <div className='space-y-3 rounded-xl border border-border bg-muted/30 p-4'>
      <div className='flex items-center justify-between gap-3'>
        <div>
          <p className='text-sm font-medium'>{t('share.face.cameraTitle')}</p>
          <p className='text-xs text-muted-foreground'>
            {t('share.recorder.upTo', { count: maxSeconds })}
          </p>
        </div>
        <span className='font-mono text-sm tabular-nums' translate='no'>
          0:{String(seconds).padStart(2, '0')} / 0:{String(maxSeconds).padStart(2, '0')}
        </span>
      </div>

      {error && <p className='text-xs text-destructive'>{error}</p>}

      <div className='flex flex-col items-center gap-3 sm:flex-row'>
        <div className='relative h-40 w-40 shrink-0 overflow-hidden rounded-full border-4 border-background bg-muted shadow'>
          {videoUrl ? (
            <video src={videoUrl} controls playsInline className='h-full w-full object-cover' />
          ) : cameraOn ? (
            <video
              ref={liveRef}
              autoPlay
              muted
              playsInline
              // Mirrored like a selfie camera; the recording itself is not
              className='h-full w-full -scale-x-100 object-cover'
            />
          ) : (
            <span className='flex h-full w-full items-center justify-center text-muted-foreground'>
              <Camera className='h-8 w-8' />
            </span>
          )}
          {recording && (
            <span className='absolute left-1/2 top-2 h-2.5 w-2.5 -translate-x-1/2 animate-pulse rounded-full bg-red-500' />
          )}
        </div>

        <div className='flex flex-1 flex-col gap-2'>
          {videoUrl ? (
            <Button type='button' variant='outline' onClick={redo} className='gap-2'>
              <RotateCcw className='h-4 w-4' />
              <span>{t('share.face.cameraRedo')}</span>
            </Button>
          ) : recording ? (
            <Button key='stop' type='button' variant='destructive' onClick={stop} className='gap-2'>
              <Square className='h-4 w-4' />
              <span>{t('share.recorder.stop')}</span>
              <span translate='no'>({maxSeconds - seconds}s)</span>
            </Button>
          ) : cameraOn ? (
            <Button key='rec' type='button' onClick={start} className='gap-2'>
              <Video className='h-4 w-4' />
              <span>{t('share.face.cameraRecord')}</span>
            </Button>
          ) : (
            <Button key='on' type='button' onClick={turnOn} className='gap-2'>
              <Camera className='h-4 w-4' />
              <span>{t('share.face.cameraOn')}</span>
            </Button>
          )}
          <p className='text-xs text-muted-foreground'>{t('share.face.cameraHint')}</p>
        </div>
      </div>
    </div>
  )
}
