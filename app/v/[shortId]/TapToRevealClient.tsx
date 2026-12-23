'use client'

import { ArrowUpRight, Lock, MessageCircle, Mic, Pause, Play, Share2, Sparkles } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { ShareClipPanel } from '@/components/share/ShareClipPanel'
import { SharePageShell } from '@/components/share/SharePageShell'
import { Button } from '@/components/ui/button'
import { reshareBadge } from '@/lib/shares/reshareBadge'
import type { ShareRecord, VoiceChainHop } from '@/lib/shares/shareStore'
import { parseSafeHttpUrl } from '@/lib/shares/validation'

interface TapToRevealClientProps {
  share: ShareRecord
  /** C6 / P6: earlier voices oldest-first, ending with this share's own voice */
  voiceChain?: VoiceChainHop[]
  /** P3: set when opened through a per-recipient link */
  recipientLabel?: string | null
  recipientToken?: string | null
  /** P10: re-shares descending from this share (modifies the badge, never gates) */
  reshareCount?: number
  /** Display name of the person who sent it, when their profile has one */
  sharerName?: string | null
}

function formatSec(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

const SITE_NAMES: Array<[RegExp, string]> = [
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'YouTube'],
  [/(^|\.)vimeo\.com$/, 'Vimeo'],
  [/(^|\.)loom\.com$/, 'Loom'],
  [/(^|\.)tiktok\.com$/, 'TikTok'],
  [/(^|\.)instagram\.com$/, 'Instagram'],
  [/(^|\.)movbe\.com$/, 'Movbe'],
]

/** "YouTube", "Vimeo"... or the bare domain, for "Watch the full video on …" */
function siteName(url: string): string {
  const host = parseSafeHttpUrl(url)?.hostname.replace(/^www\./, '') ?? ''
  return SITE_NAMES.find(([re]) => re.test(host))?.[1] ?? host
}

export function TapToRevealClient({
  share,
  voiceChain = [],
  recipientLabel = null,
  recipientToken = null,
  reshareCount = 0,
  sharerName = null,
}: TapToRevealClientProps) {
  const { t, i18n } = useTranslation()
  // Only what the sharer actually wrote: no filler text when they left it empty
  const note = share.description.trim()
  const reshareLabel = reshareBadge(reshareCount, t)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  // The sharer's camera recording: silent, played along with the voice note
  const cameraRef = useRef<HTMLVideoElement | null>(null)
  const faceVideo = share.assets.cameraVideo
  const faceImage = share.assets.avatar
  // The link-preview picture already has the face in it; with a bubble on the page, prefer
  // the plain thumbnail so the face doesn't show twice
  const stillImage =
    (faceImage
      ? share.sourceThumbnailUrl || share.assets.jpgWaveform
      : share.assets.jpgWaveform || share.sourceThumbnailUrl) || null
  const [isPlaying, setIsPlaying] = useState(false)
  const chainAudioRef = useRef<HTMLAudioElement | null>(null)
  // Index of the chain hop currently playing, or null when stopped
  const [chainIndex, setChainIndex] = useState<number | null>(null)
  const [playAllChain, setPlayAllChain] = useState(false)
  const hasChain = voiceChain.length > 1

  useEffect(() => {
    const el = chainAudioRef.current
    if (!el || chainIndex === null) return
    el.src = voiceChain[chainIndex].audioUrl
    el.play().catch(() => setChainIndex(null))
  }, [chainIndex, voiceChain])

  const playChainHop = (index: number, playAll: boolean) => {
    audioRef.current?.pause()
    cameraRef.current?.pause()
    setIsPlaying(false)
    setPlayAllChain(playAll)
    if (chainIndex === index && !playAll) {
      chainAudioRef.current?.pause()
      setChainIndex(null)
      return
    }
    setChainIndex(index)
  }

  const onChainHopEnded = () => {
    if (playAllChain && chainIndex !== null && chainIndex < voiceChain.length - 1) {
      setChainIndex(chainIndex + 1)
    } else {
      setChainIndex(null)
    }
  }
  // P9: private (expiring / view-limited) previews discourage capture. A web page cannot
  // block screenshots; it can watermark, hide content when the page loses focus, and
  // disable saving.
  const isPrivate = Boolean(share.expiresAt || share.maxViews)
  const [concealed, setConcealed] = useState(false)
  useEffect(() => {
    if (!isPrivate) return
    let timer: ReturnType<typeof setTimeout> | null = null
    const hide = () => setConcealed(true)
    const show = () => {
      if (document.visibilityState === 'visible' && document.hasFocus()) setConcealed(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'PrintScreen' || (e.metaKey && e.shiftKey)) {
        setConcealed(true)
        if (timer) clearTimeout(timer)
        timer = setTimeout(show, 2000)
      }
    }
    const onVisibility = () => (document.visibilityState === 'hidden' ? hide() : show())
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('blur', hide)
    window.addEventListener('focus', show)
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKey)
    return () => {
      if (timer) clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('blur', hide)
      window.removeEventListener('focus', show)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKey)
    }
  }, [isPrivate])
  const watermark = `${
    recipientLabel
      ? t('share.viewer.watermarkFor', { name: recipientLabel })
      : t('share.viewer.watermarkPrivate')
  } · Movbe · ${share.shortId}`
  const protectMedia = isPrivate
    ? {
        onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
        onDragStart: (e: { preventDefault: () => void }) => e.preventDefault(),
        style: { WebkitTouchCallout: 'none' } as CSSProperties,
      }
    : {}

  const [shareOpen, setShareOpen] = useState(false)

  // The "tap" (open) event is recorded server-side by the page, so P9 view limits hold.

  const toggleAudio = () => {
    const el = audioRef.current
    if (!el) return
    const camera = cameraRef.current
    if (isPlaying) {
      el.pause()
      camera?.pause()
      setIsPlaying(false)
    } else {
      chainAudioRef.current?.pause()
      setChainIndex(null)
      if (camera) {
        camera.currentTime = el.currentTime
        camera.play().catch(() => {})
      }
      el.play()
        .then(() => setIsPlaying(true))
        .catch(() => camera?.pause())
    }
  }

  // Voice note progress. Browser recordings often report no duration, so fall back to the
  // length measured when it was recorded.
  const [position, setPosition] = useState(0)
  const [voiceLength, setVoiceLength] = useState(share.audioDurationSec ?? 0)
  const onVoiceMetadata = () => {
    const d = audioRef.current?.duration
    if (d && Number.isFinite(d)) setVoiceLength(d)
  }
  const seekVoice = (e: MouseEvent<HTMLDivElement>) => {
    const el = audioRef.current
    if (!el || !voiceLength) return
    const box = e.currentTarget.getBoundingClientRect()
    el.currentTime = Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)) * voiceLength
    setPosition(el.currentTime)
    if (cameraRef.current) cameraRef.current.currentTime = el.currentTime
  }

  const onVoiceEnded = () => {
    setIsPlaying(false)
    setPosition(0)
    if (cameraRef.current) {
      cameraRef.current.pause()
      cameraRef.current.currentTime = 0
    }
  }

  const trackEvent = (eventType: 'reshare' | 'cta_click') => {
    fetch(`/api/v1/shares/${share.shortId}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eventType, recipientToken }),
    }).catch(() => {})
  }

  const safeOriginalUrl = parseSafeHttpUrl(share.originalUrl)?.toString() || '#'
  const safeCtaUrl = share.options?.ctaUrl
    ? parseSafeHttpUrl(share.options.ctaUrl)?.toString() || null
    : null

  const whatsappReplyUrl = `https://wa.me/?text=${encodeURIComponent(
    t('share.viewer.whatsappReply', { title: share.title })
  )}`
  // Movbe-hosted clips have the finished video: the clip with its own sound, the voice
  // over it and the face bubble. That is the message, so the page plays it as is.
  const finishedClip = share.assets.shareVideo || null
  const site = siteName(share.originalUrl)
  const progress = voiceLength ? Math.min(1, position / voiceLength) : 0
  const hasMedia = Boolean(finishedClip || share.assets.mp4 || stillImage)
  // Video thumbnails are wide; the generated preview picture is square
  const stillShape =
    stillImage && stillImage === share.sourceThumbnailUrl ? 'aspect-video' : 'aspect-square'
  const actionClass =
    'flex h-[3.75rem] flex-col items-center justify-center gap-1 rounded-xl border bg-card text-[13px] font-medium transition-colors hover:bg-accent'

  return (
    <SharePageShell>
      <article className='mx-auto w-full max-w-[34rem] pb-6 sm:pt-2'>
        {/* Who sent it */}
        <header className='flex items-center gap-3'>
          {faceImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={faceImage} alt='' className='h-11 w-11 shrink-0' />
          ) : (
            <span className='flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-[15px] font-semibold text-primary-foreground'>
              {sharerName ? sharerName.trim().charAt(0).toUpperCase() : <Mic className='h-5 w-5' />}
            </span>
          )}
          <div className='min-w-0 leading-snug'>
            {sharerName ? (
              <>
                <p className='truncate text-[15px] font-semibold'>{sharerName}</p>
                <p className='truncate text-[13px] text-muted-foreground'>
                  {t('share.viewer.sentYou')}
                </p>
              </>
            ) : (
              <p className='truncate text-[15px] font-semibold'>{t('share.viewer.gotVoiceNote')}</p>
            )}
            {recipientLabel && (
              <p className='truncate text-[13px] text-muted-foreground'>
                {t('share.viewer.forRecipient', { name: recipientLabel })}
              </p>
            )}
          </div>
        </header>

        <h1 className='mt-5 text-[1.625rem] font-semibold leading-[1.15] tracking-tight sm:text-[2rem]'>
          {share.title}
        </h1>
        {note && <p className='mt-2 text-[15px] leading-relaxed text-muted-foreground'>{note}</p>}

        {isPrivate && (
          <p className='mt-4 flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-[13px] leading-snug'>
            <Lock className='mt-0.5 h-3.5 w-3.5 shrink-0' />
            <span>
              {share.expiresAt
                ? t('share.viewer.privateUntil', {
                    date: new Date(share.expiresAt).toLocaleString(
                      i18n.language === 'en' ? 'en-US' : 'es-CO'
                    ),
                  })
                : t('share.viewer.private')}
            </span>
          </p>
        )}

        {hasMedia && (
          <div
            className={`relative mt-5 overflow-hidden rounded-2xl bg-black ${isPrivate ? 'select-none' : ''}`}
            {...protectMedia}
          >
            {finishedClip ? (
              <video
                src={finishedClip}
                poster={stillImage || undefined}
                controls
                playsInline
                preload='metadata'
                className='block max-h-[70vh] w-full object-contain'
              />
            ) : share.assets.mp4 ? (
              <video
                src={share.assets.mp4}
                poster={stillImage || undefined}
                controls
                playsInline
                {...(isPrivate
                  ? { controlsList: 'nodownload noremoteplayback', disablePictureInPicture: true }
                  : {})}
                className={`block aspect-square w-full object-cover transition ${concealed ? 'blur-2xl' : ''}`}
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={stillImage || ''}
                alt={share.title}
                draggable={!isPrivate}
                className={`block ${stillShape} w-full object-cover transition ${concealed ? 'blur-2xl' : ''}`}
              />
            )}

            {!finishedClip && (faceVideo || faceImage) && share.audioUrl && (
              <button
                type='button'
                onClick={toggleAudio}
                aria-label={isPlaying ? t('share.viewer.pause') : t('share.viewer.play')}
                className={`absolute bottom-3 left-3 h-24 w-24 transition sm:h-28 sm:w-28 ${
                  concealed ? 'blur-2xl' : ''
                }`}
              >
                {faceVideo ? (
                  <video
                    ref={cameraRef}
                    src={faceVideo}
                    poster={faceImage}
                    muted
                    playsInline
                    preload='metadata'
                    {...(isPrivate ? { disablePictureInPicture: true } : {})}
                    className='h-full w-full rounded-full border-4 border-white object-cover shadow-lg'
                  />
                ) : (
                  // The picture is already round, with its white ring
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={faceImage}
                    alt=''
                    draggable={false}
                    className='h-full w-full drop-shadow-lg'
                  />
                )}
              </button>
            )}

            {isPrivate && (
              <div
                aria-hidden
                className='pointer-events-none absolute inset-0 flex flex-col justify-around overflow-hidden'
              >
                {[0, 1, 2, 3].map(row => (
                  <p
                    key={row}
                    className='whitespace-nowrap -rotate-12 text-[11px] font-semibold tracking-wide text-white/25'
                  >
                    {`${watermark}   ${watermark}   ${watermark}`}
                  </p>
                ))}
              </div>
            )}
            {concealed && (
              <div className='absolute inset-0 flex items-center justify-center bg-black/60 text-sm text-white'>
                <Lock className='mr-2 h-4 w-4' />
                {t('share.viewer.privateContent')}
              </div>
            )}
          </div>
        )}

        <p className='mt-2.5 flex flex-wrap gap-x-2 text-[13px] text-muted-foreground'>
          <span>
            {t('share.viewer.fragment', {
              start: formatSec(share.segmentStart),
              end: formatSec(share.segmentEnd),
            })}
          </span>
          {reshareLabel && (
            <>
              <span aria-hidden>·</span>
              <span className={reshareCount >= 5 ? 'font-medium text-foreground' : ''}>
                {reshareLabel}
              </span>
            </>
          )}
        </p>

        {/* The voice note on its own, when it isn't already inside the finished clip */}
        {!finishedClip && share.audioUrl && (
          <div className='mt-4 flex items-center gap-3 rounded-2xl border bg-card p-3'>
            <button
              type='button'
              onClick={toggleAudio}
              aria-label={isPlaying ? t('share.viewer.pause') : t('share.viewer.play')}
              className='flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-opacity hover:opacity-90'
            >
              {isPlaying ? <Pause className='h-5 w-5' /> : <Play className='ml-0.5 h-5 w-5' />}
            </button>
            <div className='min-w-0 flex-1'>
              <div
                aria-hidden
                onClick={seekVoice}
                className='relative h-1.5 cursor-pointer rounded-full bg-muted'
              >
                <div
                  className='absolute inset-y-0 left-0 rounded-full bg-primary'
                  style={{ width: `${progress * 100}%` }}
                />
              </div>
              <div className='mt-1.5 flex justify-between text-xs tabular-nums text-muted-foreground'>
                <span>{formatSec(position)}</span>
                <span>{formatSec(voiceLength)}</span>
              </div>
            </div>
            <audio
              ref={audioRef}
              src={share.audioUrl}
              preload='metadata'
              onLoadedMetadata={onVoiceMetadata}
              onTimeUpdate={() => setPosition(audioRef.current?.currentTime ?? 0)}
              onEnded={onVoiceEnded}
              className='hidden'
            />
          </div>
        )}

        {share.transcript && (
          <p
            className={`mt-3 text-sm italic leading-relaxed text-muted-foreground ${
              isPrivate ? 'select-none' : ''
            } ${concealed ? 'blur-sm' : ''}`}
          >
            “{share.transcript}”
          </p>
        )}

        <Button asChild size='lg' className='mt-5 h-12 w-full text-[15px]'>
          <a href={safeOriginalUrl} target='_blank' rel='noopener noreferrer'>
            {site ? t('share.viewer.watchFull', { site }) : t('share.viewer.watchFullPlain')}
            <ArrowUpRight className='ml-1.5 h-4 w-4' />
          </a>
        </Button>

        {safeCtaUrl && share.options?.ctaLabel && (
          <Button
            asChild
            variant='secondary'
            size='lg'
            className='mt-2 h-12 w-full text-[15px]'
            onClick={() => trackEvent('cta_click')}
          >
            <a href={safeCtaUrl} target='_blank' rel='noopener noreferrer'>
              <Sparkles className='mr-2 h-4 w-4' />
              {share.options.ctaLabel}
            </a>
          </Button>
        )}

        <div className={`mt-3 grid gap-2 ${isPrivate ? 'grid-cols-2' : 'grid-cols-3'}`}>
          <a
            href={whatsappReplyUrl}
            target='_blank'
            rel='noopener noreferrer'
            className={actionClass}
          >
            <MessageCircle className='h-[18px] w-[18px]' />
            {t('share.viewer.reply')}
          </a>
          {/* Private previews ask not to be forwarded, so they can't be shared on */}
          {!isPrivate && (
            <button
              type='button'
              aria-expanded={shareOpen}
              onClick={() => setShareOpen(open => !open)}
              className={`${actionClass} ${shareOpen ? 'border-foreground/30 bg-accent' : ''}`}
            >
              <Share2 className='h-[18px] w-[18px]' />
              {t('share.viewer.share')}
            </button>
          )}
          <Link
            href={`/share?url=${encodeURIComponent(share.originalUrl)}&parent=${share.id}`}
            onClick={() => trackEvent('reshare')}
            className={actionClass}
          >
            <Mic className='h-[18px] w-[18px]' />
            {t('share.viewer.addVoice')}
          </Link>
        </div>

        {shareOpen && !isPrivate && (
          <div className='mt-2'>
            <ShareClipPanel
              shortId={share.shortId}
              title={share.title}
              hasVideo={Boolean(share.assets.shareVideo)}
              recipientToken={recipientToken}
              onShared={() => trackEvent('reshare')}
            />
          </div>
        )}

        {/* Voice chain (C6 / P6): every re-share adds a voice */}
        {hasChain && (
          <section className='mt-9'>
            <div className='flex items-baseline justify-between gap-3'>
              <h2 className='text-[15px] font-semibold'>
                {t('share.viewer.voicesTitle')}{' '}
                <span className='font-normal text-muted-foreground'>{voiceChain.length}</span>
              </h2>
              <button
                type='button'
                className='inline-flex items-center gap-1.5 text-sm font-medium hover:underline'
                onClick={() => {
                  if (playAllChain && chainIndex !== null) {
                    chainAudioRef.current?.pause()
                    setChainIndex(null)
                  } else {
                    playChainHop(0, true)
                  }
                }}
              >
                {playAllChain && chainIndex !== null ? (
                  <Pause className='h-3.5 w-3.5' />
                ) : (
                  <Play className='h-3.5 w-3.5' />
                )}
                {t('share.viewer.playAll')}
              </button>
            </div>
            <ol className='mt-3 divide-y overflow-hidden rounded-2xl border bg-card'>
              {voiceChain.map((hop, index) => {
                const active = chainIndex === index
                const isCurrent = index === voiceChain.length - 1
                return (
                  <li key={hop.shortId}>
                    <button
                      type='button'
                      onClick={() => playChainHop(index, false)}
                      className={`flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-accent ${
                        active ? 'bg-accent' : ''
                      }`}
                    >
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-medium ${
                          active
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-muted text-muted-foreground'
                        }`}
                      >
                        {active ? <Pause className='h-3.5 w-3.5' /> : index + 1}
                      </span>
                      <span className='min-w-0 flex-1 truncate text-sm'>
                        {hop.sharerName ||
                          (index === 0 ? t('share.viewer.firstSharer') : t('share.viewer.someone'))}
                        {isCurrent && (
                          <span className='text-muted-foreground'>
                            {' '}
                            · {t('share.viewer.sentToYou')}
                          </span>
                        )}
                      </span>
                      {hop.audioDurationSec ? (
                        <span className='shrink-0 text-xs tabular-nums text-muted-foreground'>
                          {formatSec(hop.audioDurationSec)}
                        </span>
                      ) : null}
                    </button>
                  </li>
                )
              })}
            </ol>
            <audio ref={chainAudioRef} onEnded={onChainHopEnded} className='hidden' />
          </section>
        )}

        {/* Free-plan branding (hidden on paid plans) */}
        {!share.options?.hideBranding && (
          <footer className='mt-10 border-t pt-4 text-center'>
            <Link
              href='/share'
              className='text-[13px] text-muted-foreground transition-colors hover:text-foreground'
            >
              {t('share.viewer.footer')}
            </Link>
          </footer>
        )}
      </article>
    </SharePageShell>
  )
}
