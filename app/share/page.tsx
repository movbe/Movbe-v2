'use client'

import { Check, Copy, ExternalLink, Library, Loader2, Share2, Sparkles } from 'lucide-react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Suspense, useEffect, useState } from 'react'

import HeaderDynamic from '@/components/HeaderDynamic'
import Sidebar from '@/components/Sidebar'
import { AudioRecorder } from '@/components/share/AudioRecorder'
import { FragmentSuggestions } from '@/components/share/FragmentSuggestions'
import { RecipientVariantsPanel } from '@/components/share/RecipientVariantsPanel'
import { ShareVideoButton } from '@/components/share/ShareVideoButton'
import { ShareAnalyticsPanel } from '@/components/share/ShareAnalyticsPanel'
import { VideoScrubber } from '@/components/share/VideoScrubber'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useAuth } from '@/contexts/AuthContext'
import { authFetch } from '@/lib/auth/authFetch'
import { useToast } from '@/lib/hooks/use-toast'
import type { VideoOEmbedMetadata } from '@/lib/shares/oembed'
import { SHARE_TONES, type ShareToneChoice } from '@/lib/shares/quotas'
import type { AudioTemplateRecord, ShareQuotaStatus } from '@/lib/shares/shareStore'
import { useAppDispatch } from '@/lib/store/hooks'
import { toggleSidebar } from '@/lib/store/slices/sidebarSlice'

interface ShareResult {
  shortId: string
  shareUrl: string
  tapUrl: string
  assets: {
    webp?: string
    mp4?: string
    gif?: string
    jpgWaveform?: string
    shareVideo?: string
  }
  sizes: {
    webp: number
    mp4: number
    gif: number
    jpgWaveform: number
  }
  usedSourceClip?: boolean
  usedFfmpeg?: boolean
  expiresAt?: string | null
  maxViews?: number | null
}

const TONE_LABELS: Record<ShareToneChoice, string> = {
  auto: '✨ Automático',
  profesional: '💼 Profesional',
  casual: '🙂 Casual',
  familiar: '💛 Familiar',
}
const TONE_CHOICES: ShareToneChoice[] = ['auto', ...SHARE_TONES]

const EXPIRY_OPTIONS = [
  { value: '', label: 'Nunca' },
  { value: '1', label: '1 hora' },
  { value: '24', label: '24 horas' },
  { value: '168', label: '7 días' },
]

const VIEW_LIMIT_OPTIONS = [
  { value: '', label: 'Sin límite' },
  { value: '1', label: 'Una sola vez' },
  { value: '3', label: '3 veces' },
  { value: '10', label: '10 veces' },
]

const selectClass =
  'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

function SharePageInner() {
  const dispatch = useAppDispatch()
  const { toast } = useToast()
  const { user, loading: authLoading } = useAuth()
  const searchParams = useSearchParams()

  const [videoUrl, setVideoUrl] = useState(searchParams.get('url') || '')
  const [parentShareId] = useState(searchParams.get('parent') || '')
  const [oembed, setOembed] = useState<VideoOEmbedMetadata | null>(null)
  const [loadingOembed, setLoadingOembed] = useState(false)

  const [segment, setSegment] = useState({ start: 0, end: 8 })
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [ctaLabel, setCtaLabel] = useState('')
  const [ctaUrl, setCtaUrl] = useState('')

  const [audioBlob, setAudioBlob] = useState<Blob | null>(null)
  const [audioDurationSec, setAudioDurationSec] = useState(0)
  const [selectedTemplateUrl, setSelectedTemplateUrl] = useState<string | null>(null)
  const [templates, setTemplates] = useState<AudioTemplateRecord[]>([])

  const [tone, setTone] = useState<ShareToneChoice>('auto')
  const [expiresInHours, setExpiresInHours] = useState('')
  const [maxViews, setMaxViews] = useState('')
  const [plan, setPlan] = useState<ShareQuotaStatus | null>(null)

  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<ShareResult | null>(null)
  const [copied, setCopied] = useState(false)

  const features = plan?.features
  const maxAudioSeconds = plan?.maxAudioSeconds ?? 15

  useEffect(() => {
    if (authLoading || !user) return
    authFetch('/api/v1/plan')
      .then(r => (r.ok ? r.json() : null))
      .then(d => setPlan(d?.plan ?? null))
      .catch(() => {})
    authFetch('/api/v1/voice-library')
      .then(r => (r.ok ? r.json() : { templates: [] }))
      .then(d => setTemplates(d.templates || []))
      .catch(() => {})
  }, [authLoading, user])

  const lookupUrl = async (raw: string) => {
    if (!raw.trim()) return
    try {
      new URL(raw)
    } catch {
      return
    }
    setLoadingOembed(true)
    try {
      const res = await fetch(`/api/v1/oembed?url=${encodeURIComponent(raw)}`)
      if (res.ok) {
        const data = (await res.json()) as VideoOEmbedMetadata
        setOembed(data)
        if (!title) setTitle(data.title)
      }
    } finally {
      setLoadingOembed(false)
    }
  }

  useEffect(() => {
    if (videoUrl) {
      lookupUrl(videoUrl)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleSaveToLibrary = async (blob: Blob, durationSec: number, tplTitle: string) => {
    const fd = new FormData()
    fd.append('title', tplTitle)
    fd.append('durationSec', String(durationSec))
    fd.append('audio', blob, 'intro.webm')
    const res = await authFetch('/api/v1/voice-library', { method: 'POST', body: fd })
    if (res.ok) {
      const { template } = (await res.json()) as { template: AudioTemplateRecord }
      setTemplates(prev => [template, ...prev])
      toast({ title: 'Guardado en Voice Library', description: template.title })
    } else {
      const data = await res.json().catch(() => ({}))
      toast({
        title: 'No se pudo guardar en Voice Library',
        description: data.error || `Error ${res.status}`,
        variant: 'destructive',
      })
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!videoUrl.trim() || (!audioBlob && !selectedTemplateUrl)) {
      toast({
        title: 'Falta video o nota de voz',
        description: 'Pega un URL de video y graba (o selecciona) tu nota de voz.',
        variant: 'destructive',
      })
      return
    }

    setSubmitting(true)
    setResult(null)
    try {
      const fd = new FormData()
      fd.append('originalUrl', videoUrl.trim())
      fd.append('segmentStart', String(segment.start))
      fd.append('segmentEnd', String(segment.end))
      fd.append('title', title.trim())
      fd.append('description', description.trim())
      fd.append('audioDurationSec', String(audioDurationSec || 8))
      fd.append('tone', tone)
      if (features?.verticalCtaEnabled) {
        if (ctaLabel.trim()) fd.append('ctaLabel', ctaLabel.trim())
        if (ctaUrl.trim()) fd.append('ctaUrl', ctaUrl.trim())
      }
      if (features?.expiringPreviewsEnabled) {
        if (expiresInHours) fd.append('expiresInHours', expiresInHours)
        if (maxViews) fd.append('maxViews', maxViews)
      }
      if (parentShareId) fd.append('parentShareId', parentShareId)

      if (audioBlob) {
        fd.append('audio', audioBlob, 'commentary.webm')
      } else if (selectedTemplateUrl) {
        fd.append('existingAudioUrl', selectedTemplateUrl)
      }

      const res = await authFetch('/api/v1/shares', { method: 'POST', body: fd })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Error generando preview')
      }

      const created = data as ShareResult
      setResult(created)
      toast({
        title: '¡Preview con voz listo!',
        description: created.assets.shareVideo
          ? 'Envía el video por WhatsApp: tu voz suena sobre el video original.'
          : 'Ya puedes compartir el link por WhatsApp, Telegram o iMessage.',
      })
    } catch (err) {
      toast({
        title: 'Error',
        description: err instanceof Error ? err.message : 'No se pudo generar el preview',
        variant: 'destructive',
      })
    } finally {
      setSubmitting(false)
    }
  }

  const copyLink = async () => {
    if (!result) return
    await navigator.clipboard.writeText(result.shareUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className='flex flex-col min-h-screen'>
      <HeaderDynamic onMenuClick={() => dispatch(toggleSidebar())} />
      <div className='flex flex-1 pt-16 sm:pt-20'>
        <Sidebar />
        <main className='flex-1 p-4 md:p-8 max-w-4xl mx-auto w-full space-y-6'>
          <div>
            {plan && (
              <Badge variant='secondary' className='mb-2 uppercase'>
                Plan {plan.planTier}
                {plan.monthlyLimit !== null
                  ? ` · ${plan.usedThisMonth}/${plan.monthlyLimit} este mes`
                  : ''}
              </Badge>
            )}
            <h1 className='text-2xl md:text-3xl font-bold'>Comparte un video con tu voz</h1>
            <p className='text-sm text-muted-foreground mt-1'>
              Pega el link, elige el fragmento y graba tu nota de voz. Te lo dejamos listo para
              enviar por WhatsApp, Telegram o iMessage.
            </p>
          </div>

          {!authLoading && !user && (
            <Card className='border-primary/40'>
              <CardHeader>
                <CardTitle className='text-lg'>Inicia sesión para compartir con tu voz</CardTitle>
                <CardDescription>
                  Necesitas una cuenta de Movbe para generar previews, guardar intros en tu Voice
                  Library y ver tus analíticas.
                </CardDescription>
              </CardHeader>
              <CardContent className='flex flex-col sm:flex-row gap-2'>
                <Button asChild>
                  <Link href='/auth/login'>Iniciar sesión</Link>
                </Button>
                <Button asChild variant='outline'>
                  <Link href='/auth/register'>Crear cuenta</Link>
                </Button>
              </CardContent>
            </Card>
          )}

          {user && plan && !plan.canCreateShare && (
            <div className='flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm'>
              <span>
                Usaste tus {plan.monthlyLimit} videos con voz de este mes. Mejora tu plan para
                seguir compartiendo.
              </span>
              <Button asChild size='sm'>
                <Link href='/pricing'>Ver planes</Link>
              </Button>
            </div>
          )}

          {parentShareId && (
            <div className='rounded-lg border border-primary/40 bg-primary/5 px-4 py-3 text-sm'>
              Estás re-compartiendo: tu nota de voz se sumará a la cadena de voces de este video.
            </div>
          )}

          <form onSubmit={handleSubmit} className='space-y-6'>
            <Card>
              <CardHeader>
                <CardTitle className='text-lg'>1. Video de origen</CardTitle>
                <CardDescription>YouTube, Vimeo, Loom o cualquier URL de video</CardDescription>
              </CardHeader>
              <CardContent className='space-y-4'>
                <div className='flex gap-2'>
                  <Input
                    value={videoUrl}
                    onChange={e => setVideoUrl(e.target.value)}
                    placeholder='https://www.youtube.com/watch?v=...'
                    required
                  />
                  <Button
                    type='button'
                    variant='secondary'
                    onClick={() => lookupUrl(videoUrl)}
                    disabled={loadingOembed}
                  >
                    {loadingOembed ? <Loader2 className='h-4 w-4 animate-spin' /> : 'Cargar'}
                  </Button>
                </div>

                {oembed && (
                  <VideoScrubber
                    title={oembed.title}
                    provider={oembed.provider}
                    thumbnailUrl={oembed.thumbnailUrl}
                    start={segment.start}
                    end={segment.end}
                    maxDuration={
                      oembed.duration && oembed.duration > 15 ? Math.floor(oembed.duration) : 180
                    }
                    onChange={setSegment}
                  />
                )}

                {oembed?.provider === 'movbe' && user && (
                  <FragmentSuggestions
                    videoUrl={videoUrl.trim()}
                    current={segment}
                    onPick={setSegment}
                  />
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className='text-lg'>2. Tu voz</CardTitle>
                <CardDescription>
                  Graba una nota nueva o reutiliza una de tu Voice Library
                </CardDescription>
              </CardHeader>
              <CardContent className='space-y-4'>
                <AudioRecorder
                  key={maxAudioSeconds}
                  maxSeconds={maxAudioSeconds}
                  onAudioReady={(blob, dur) => {
                    setAudioBlob(blob)
                    setAudioDurationSec(dur)
                    if (blob) setSelectedTemplateUrl(null)
                  }}
                  onSaveToLibrary={features?.voiceLibraryEnabled ? handleSaveToLibrary : undefined}
                />

                {features && !features.voiceLibraryEnabled && (
                  <p className='text-xs text-muted-foreground'>
                    Voice Library (guardar intros reutilizables) disponible desde el plan{' '}
                    <Link href='/pricing' className='underline'>
                      Pro
                    </Link>
                    .
                  </p>
                )}

                {features?.voiceLibraryEnabled && templates.length > 0 && (
                  <div className='space-y-2'>
                    <Label className='flex items-center gap-1.5 text-xs text-muted-foreground'>
                      <Library className='h-3.5 w-3.5' />O elige de tu Voice Library
                    </Label>
                    <div className='flex flex-wrap gap-2'>
                      {templates.map(tpl => {
                        const active = selectedTemplateUrl === tpl.audioUrl && !audioBlob
                        return (
                          <Button
                            key={tpl.id}
                            type='button'
                            size='sm'
                            variant={active ? 'default' : 'outline'}
                            onClick={() => {
                              setSelectedTemplateUrl(tpl.audioUrl)
                              setAudioDurationSec(tpl.durationSec)
                              setAudioBlob(null)
                            }}
                          >
                            {tpl.title} ({Math.round(tpl.durationSec)}s)
                          </Button>
                        )
                      })}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className='text-lg'>3. Contexto, tono y opciones</CardTitle>
              </CardHeader>
              <CardContent className='space-y-3'>
                <div className='space-y-1.5'>
                  <Label>Tono</Label>
                  <div className='flex flex-wrap gap-2'>
                    {TONE_CHOICES.map(t => (
                      <Button
                        key={t}
                        type='button'
                        size='sm'
                        variant={tone === t ? 'default' : 'outline'}
                        onClick={() => setTone(t)}
                      >
                        {TONE_LABELS[t]}
                      </Button>
                    ))}
                  </div>
                  {tone === 'auto' && (
                    <p className='text-xs text-muted-foreground'>
                      Elegimos el tono según el título y la descripción que escribas.
                    </p>
                  )}
                </div>
                <div className='space-y-1.5'>
                  <Label>Título del preview</Label>
                  <Input
                    value={title}
                    onChange={e => setTitle(e.target.value)}
                    placeholder='Ej: Casa en El Poblado — mira el minuto 1:20'
                  />
                </div>
                <div className='space-y-1.5'>
                  <Label>Nota corta</Label>
                  <Textarea
                    value={description}
                    onChange={e => setDescription(e.target.value)}
                    placeholder='Por qué deberían ver este fragmento...'
                    rows={2}
                  />
                </div>
                {features?.verticalCtaEnabled ? (
                  <div className='grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1'>
                    <div className='space-y-1.5'>
                      <Label>Texto botón CTA</Label>
                      <Input
                        value={ctaLabel}
                        onChange={e => setCtaLabel(e.target.value)}
                        placeholder='Ej: Agendar llamada'
                      />
                    </div>
                    <div className='space-y-1.5'>
                      <Label>URL del CTA</Label>
                      <Input
                        value={ctaUrl}
                        onChange={e => setCtaUrl(e.target.value)}
                        placeholder='https://calendly.com/...'
                      />
                    </div>
                  </div>
                ) : (
                  features && (
                    <p className='text-xs text-muted-foreground'>
                      Botón CTA (agendar, pagar, comprar) disponible en el plan{' '}
                      <Link href='/pricing' className='underline'>
                        Business
                      </Link>
                      .
                    </p>
                  )
                )}

                {features?.expiringPreviewsEnabled ? (
                  <div className='grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1'>
                    <div className='space-y-1.5'>
                      <Label htmlFor='expires'>Expira en</Label>
                      <select
                        id='expires'
                        className={selectClass}
                        value={expiresInHours}
                        onChange={e => setExpiresInHours(e.target.value)}
                      >
                        {EXPIRY_OPTIONS.map(o => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className='space-y-1.5'>
                      <Label htmlFor='max-views'>Se puede abrir</Label>
                      <select
                        id='max-views'
                        className={selectClass}
                        value={maxViews}
                        onChange={e => setMaxViews(e.target.value)}
                      >
                        {VIEW_LIMIT_OPTIONS.map(o => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    {(expiresInHours || maxViews) && (
                      <p className='sm:col-span-2 text-xs text-muted-foreground'>
                        🔒 Preview privado: se comparte solo como link (un video enviado al chat no
                        caduca). Al abrirlo verá una marca de agua con su nombre, el contenido se
                        oculta si cambia de app y no se puede descargar. Ningún sitio web puede
                        bloquear las capturas de pantalla por completo.
                      </p>
                    )}
                  </div>
                ) : (
                  features && (
                    <p className='text-xs text-muted-foreground'>
                      Previews que expiran o se ven una sola vez: plan{' '}
                      <Link href='/pricing' className='underline'>
                        Enterprise
                      </Link>
                      .
                    </p>
                  )
                )}
              </CardContent>
            </Card>

            <Button
              type='submit'
              size='lg'
              className='w-full gap-2'
              disabled={submitting || authLoading || !user}
            >
              {submitting ? (
                <>
                  <Loader2 className='h-4 w-4 animate-spin' />
                  Preparando tu video…
                </>
              ) : (
                <>
                  <Sparkles className='h-4 w-4' />
                  Generar Link Movbe con Voz
                </>
              )}
            </Button>
          </form>

          {result && (
            <Card className='border-primary/40 bg-primary/5'>
              <CardHeader>
                <CardTitle className='text-lg flex items-center gap-2'>
                  <Share2 className='h-5 w-5 text-primary' />
                  ¡Listo para compartir!
                </CardTitle>
                <CardDescription>Envíalo por WhatsApp, Telegram o iMessage.</CardDescription>
              </CardHeader>
              <CardContent className='space-y-4'>
                {result.assets.shareVideo ? (
                  <ShareVideoButton
                    shortId={result.shortId}
                    caption={`${description.trim() || title.trim() || oembed?.title || 'Mira este video'}
${result.shareUrl}`}
                  />
                ) : (
                  <p className='text-xs text-muted-foreground'>
                    Para enviar un video que se reproduce dentro de WhatsApp con su sonido original,
                    usa un video subido a Movbe. Los videos de YouTube, Vimeo y otros sitios se
                    comparten como link.
                  </p>
                )}

                <div className='flex flex-col sm:flex-row gap-2'>
                  <Input readOnly value={result.shareUrl} className='font-mono text-xs flex-1' />
                  <div className='flex gap-2'>
                    <Button
                      type='button'
                      onClick={copyLink}
                      variant='secondary'
                      className='gap-1.5 flex-1 sm:flex-initial'
                    >
                      {copied ? <Check className='h-4 w-4' /> : <Copy className='h-4 w-4' />}
                      {copied ? 'Copiado' : 'Copiar'}
                    </Button>
                    <Button asChild variant='outline' className='flex-1 sm:flex-initial'>
                      <Link href={`/v/${result.shortId}`}>
                        <ExternalLink className='h-4 w-4 mr-1.5' />
                        Ver página
                      </Link>
                    </Button>
                  </div>
                </div>

                <p className='text-xs text-muted-foreground'>
                  {result.usedFfmpeg === false
                    ? 'Preview simplificado: se usó la miniatura del video.'
                    : result.usedSourceClip
                      ? 'El preview muestra el fragmento que elegiste.'
                      : 'El preview usa la miniatura del video.'}
                </p>

                {(result.expiresAt || result.maxViews) && (
                  <p className='text-xs text-muted-foreground'>
                    {result.expiresAt &&
                      `Expira el ${new Date(result.expiresAt).toLocaleString('es')}. `}
                    {result.maxViews &&
                      (result.maxViews === 1
                        ? 'Se puede abrir una sola vez.'
                        : `Se puede abrir ${result.maxViews} veces.`)}
                  </p>
                )}

                {features?.perRecipientEnabled && (
                  <RecipientVariantsPanel
                    shortId={result.shortId}
                    maxAudioSeconds={maxAudioSeconds}
                  />
                )}
              </CardContent>
            </Card>
          )}

          <ShareAnalyticsPanel refreshKey={result ? 1 : 0} />
        </main>
      </div>
    </div>
  )
}

export default function SharePage() {
  return (
    <Suspense fallback={<div className='p-8 text-center text-sm'>Cargando...</div>}>
      <SharePageInner />
    </Suspense>
  )
}
