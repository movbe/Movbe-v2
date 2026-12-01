'use client'

import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  MessageCircle,
  Mic,
  Pause,
  Play,
  Share2,
  Sparkles,
  Volume2,
} from 'lucide-react'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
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
}

/** P4 manual tone modes */
const TONE_COPY = {
  profesional: {
    badge: 'Nota de voz',
    reply: (title: string) => `Gracias por compartir "${title}". Lo revisé y te escribo.`,
  },
  casual: {
    badge: 'El video lleva tu voz',
    reply: (title: string) =>
      `Acabo de escuchar tu nota sobre "${title}". ¡Gracias por compartirlo!`,
  },
  familiar: {
    badge: '💛 Con cariño',
    reply: (title: string) => `¡Me encantó! Gracias por mandarme "${title}" 💛`,
  },
} as const

/** P10: badge grows with re-shares; purely cosmetic */
function reshareBadge(count: number): string | null {
  if (count >= 20) return `🔥 Viral · re-compartido ${count} veces`
  if (count >= 5) return `⭐ Popular · re-compartido ${count} veces`
  if (count >= 1) return `Re-compartido ${count} ${count === 1 ? 'vez' : 'veces'}`
  return null
}

function formatSec(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

export function TapToRevealClient({
  share,
  voiceChain = [],
  recipientLabel = null,
  recipientToken = null,
  reshareCount = 0,
}: TapToRevealClientProps) {
  const toneCopy = TONE_COPY[share.options?.tone ?? 'casual'] ?? TONE_COPY.casual
  const reshareLabel = reshareBadge(reshareCount)
  const audioRef = useRef<HTMLAudioElement | null>(null)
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
  const [showLayer2, setShowLayer2] = useState(true)
  const [showLayer3, setShowLayer3] = useState(true)

  // The "tap" (open) event is recorded server-side by the page, so P9 view limits hold.

  const toggleAudio = () => {
    const el = audioRef.current
    if (!el) return
    if (isPlaying) {
      el.pause()
      setIsPlaying(false)
    } else {
      chainAudioRef.current?.pause()
      setChainIndex(null)
      el.play()
        .then(() => setIsPlaying(true))
        .catch(() => {})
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

  const whatsappReplyUrl = `https://wa.me/?text=${encodeURIComponent(toneCopy.reply(share.title))}`

  return (
    <div className='min-h-screen bg-gradient-to-b from-zinc-950 via-zinc-900 to-black text-zinc-100 px-4 py-8'>
      <div className='max-w-xl mx-auto space-y-5'>
        {/* Brand Header */}
        <div className='flex items-center justify-between'>
          <Link href='/' className='flex items-center gap-2 font-bold text-lg tracking-tight'>
            <span className='inline-flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/20 text-cyan-400'>
              <Volume2 className='h-4 w-4' />
            </span>
            Movbe
          </Link>
          <Badge variant='secondary' className='bg-cyan-500/15 text-cyan-300 border-cyan-500/30'>
            {toneCopy.badge}
          </Badge>
        </div>

        {(recipientLabel || reshareLabel) && (
          <div className='flex flex-wrap gap-2'>
            {recipientLabel && (
              <Badge className='bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'>
                Para: {recipientLabel}
              </Badge>
            )}
            {reshareLabel && (
              <Badge
                className={
                  reshareCount >= 5
                    ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                    : 'bg-zinc-800 text-zinc-300 border border-zinc-700'
                }
              >
                {reshareLabel}
              </Badge>
            )}
          </div>
        )}

        {/* Layer 1: Preview + Sharer Voice Note */}
        <Card className='border-zinc-800 bg-zinc-900/80 backdrop-blur'>
          <CardHeader className='pb-3'>
            <div className='flex items-center justify-between gap-2'>
              <Badge variant='outline' className='border-zinc-700 text-zinc-300'>
                Fragmento {formatSec(share.segmentStart)} – {formatSec(share.segmentEnd)}
              </Badge>
              {share.audioDurationSec ? (
                <span className='text-xs text-zinc-400'>
                  Nota de voz · {Math.round(share.audioDurationSec)}s
                </span>
              ) : null}
            </div>
            <CardTitle className='text-xl text-white pt-1'>{share.title}</CardTitle>
          </CardHeader>

          <CardContent className='space-y-4'>
            {share.assets.mp4 ? (
              <div className='relative overflow-hidden rounded-xl border border-zinc-800 bg-black aspect-square max-h-80 mx-auto'>
                <video
                  src={share.assets.mp4}
                  poster={share.assets.jpgWaveform || share.sourceThumbnailUrl || undefined}
                  controls
                  playsInline
                  className='w-full h-full object-cover'
                />
              </div>
            ) : share.assets.jpgWaveform || share.sourceThumbnailUrl ? (
              <div className='relative overflow-hidden rounded-xl border border-zinc-800 bg-black aspect-square max-h-80 mx-auto'>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={share.assets.jpgWaveform || share.sourceThumbnailUrl || ''}
                  alt={share.title}
                  className='w-full h-full object-cover'
                />
              </div>
            ) : null}

            {share.audioUrl && (
              <div className='flex items-center gap-3 rounded-xl border border-cyan-500/30 bg-cyan-950/30 p-3'>
                <Button
                  type='button'
                  size='icon'
                  onClick={toggleAudio}
                  className='h-11 w-11 rounded-full bg-cyan-500 hover:bg-cyan-400 text-zinc-950 shrink-0'
                >
                  {isPlaying ? <Pause className='h-5 w-5' /> : <Play className='h-5 w-5 ml-0.5' />}
                </Button>
                <div className='flex-1 min-w-0'>
                  <p className='text-sm font-medium text-cyan-200'>
                    Escuchar voz de quien comparte
                  </p>
                  <p className='text-xs text-zinc-400 truncate'>{share.description}</p>
                </div>
                <audio
                  ref={audioRef}
                  src={share.audioUrl}
                  onEnded={() => setIsPlaying(false)}
                  className='hidden'
                />
              </div>
            )}

            {/* Primary Destination CTA */}
            <Button asChild className='w-full bg-white text-zinc-950 hover:bg-zinc-200' size='lg'>
              <a href={safeOriginalUrl} target='_blank' rel='noopener noreferrer'>
                <ExternalLink className='h-4 w-4 mr-2' />
                Abrir video completo
              </a>
            </Button>
          </CardContent>
        </Card>

        {/* Voice chain (C6 / P6): every re-share adds a voice */}
        {hasChain && (
          <Card className='border-zinc-800 bg-zinc-900/60'>
            <CardHeader className='pb-2'>
              <div className='flex items-center justify-between gap-2'>
                <CardTitle className='text-sm font-medium text-zinc-200 flex items-center gap-2'>
                  <Mic className='h-4 w-4 text-cyan-400' />
                  Cadena de voces · {voiceChain.length}
                </CardTitle>
                <Button
                  type='button'
                  size='sm'
                  variant='outline'
                  className='border-zinc-700 text-zinc-200 h-8'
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
                    <Pause className='h-3.5 w-3.5 mr-1.5' />
                  ) : (
                    <Play className='h-3.5 w-3.5 mr-1.5' />
                  )}
                  Escuchar todas
                </Button>
              </div>
            </CardHeader>
            <CardContent className='pt-0 pb-4'>
              <ol className='space-y-1.5'>
                {voiceChain.map((hop, index) => {
                  const active = chainIndex === index
                  const isCurrent = index === voiceChain.length - 1
                  return (
                    <li key={hop.shortId}>
                      <button
                        type='button'
                        onClick={() => playChainHop(index, false)}
                        className={`w-full flex items-center gap-3 rounded-lg border px-3 py-2 text-left transition-colors ${
                          active
                            ? 'border-cyan-500/50 bg-cyan-950/40'
                            : 'border-zinc-800 hover:border-zinc-700'
                        }`}
                      >
                        <span className='inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-zinc-800 text-xs text-zinc-300'>
                          {active ? <Pause className='h-3.5 w-3.5' /> : index + 1}
                        </span>
                        <span className='flex-1 min-w-0'>
                          <span className='block text-sm text-zinc-200 truncate'>
                            {hop.sharerName ||
                              (index === 0 ? 'Quien lo compartió primero' : 'Alguien')}
                            {isCurrent ? ' · te lo envió' : ''}
                          </span>
                        </span>
                        {hop.audioDurationSec ? (
                          <span className='text-xs text-zinc-500 shrink-0'>
                            {Math.round(hop.audioDurationSec)}s
                          </span>
                        ) : null}
                      </button>
                    </li>
                  )
                })}
              </ol>
              <audio ref={chainAudioRef} onEnded={onChainHopEnded} className='hidden' />
            </CardContent>
          </Card>
        )}

        {/* Layer 2: Context & Transcript (Tap-to-Reveal P5) */}
        <Card className='border-zinc-800 bg-zinc-900/60'>
          <button
            type='button'
            onClick={() => setShowLayer2(v => !v)}
            className='w-full flex items-center justify-between px-5 py-3.5 text-left'
          >
            <span className='text-sm font-medium text-zinc-200'>Contexto del fragmento</span>
            {showLayer2 ? (
              <ChevronUp className='h-4 w-4 text-zinc-400' />
            ) : (
              <ChevronDown className='h-4 w-4 text-zinc-400' />
            )}
          </button>
          {showLayer2 && (
            <CardContent className='pt-0 pb-4 text-sm text-zinc-300 space-y-2'>
              <p>{share.description}</p>
              {share.transcript && (
                <p className='text-xs text-zinc-400 italic'>“{share.transcript}”</p>
              )}
            </CardContent>
          )}
        </Card>

        {/* Layer 3: Quick Replies & Vertical CTAs (P5 + P8 + P6 Reshare) */}
        <Card className='border-zinc-800 bg-zinc-900/60'>
          <button
            type='button'
            onClick={() => setShowLayer3(v => !v)}
            className='w-full flex items-center justify-between px-5 py-3.5 text-left'
          >
            <span className='text-sm font-medium text-zinc-200'>Acciones rápidas</span>
            {showLayer3 ? (
              <ChevronUp className='h-4 w-4 text-zinc-400' />
            ) : (
              <ChevronDown className='h-4 w-4 text-zinc-400' />
            )}
          </button>
          {showLayer3 && (
            <CardContent className='pt-0 pb-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5'>
              {safeCtaUrl && share.options?.ctaLabel && (
                <Button
                  asChild
                  className='sm:col-span-2 bg-cyan-500 hover:bg-cyan-400 text-zinc-950 font-semibold'
                  onClick={() => trackEvent('cta_click')}
                >
                  <a href={safeCtaUrl} target='_blank' rel='noopener noreferrer'>
                    <Sparkles className='h-4 w-4 mr-2' />
                    {share.options.ctaLabel}
                  </a>
                </Button>
              )}

              <Button asChild variant='outline' className='border-zinc-700 text-zinc-200'>
                <a href={whatsappReplyUrl} target='_blank' rel='noopener noreferrer'>
                  <MessageCircle className='h-4 w-4 mr-2 text-emerald-400' />
                  Responder por WhatsApp
                </a>
              </Button>

              <Button
                asChild
                variant='outline'
                className='border-zinc-700 text-zinc-200'
                onClick={() => trackEvent('reshare')}
              >
                <Link
                  href={`/share?url=${encodeURIComponent(share.originalUrl)}&parent=${share.id}`}
                >
                  <Share2 className='h-4 w-4 mr-2 text-cyan-400' />
                  Re-compartir con mi voz
                </Link>
              </Button>
            </CardContent>
          )}
        </Card>

        {/* PLG Viral Footer — Free plan branding (hidden on paid plans) */}
        {!share.options?.hideBranding && (
          <div className='text-center pt-2'>
            <Link
              href='/share'
              className='inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-cyan-300 transition-colors'
            >
              <Mic className='h-3.5 w-3.5' />
              Compartido con Movbe — Crea tu propio preview con voz gratis
            </Link>
          </div>
        )}
      </div>
    </div>
  )
}
