'use client'

import {
  Check,
  Copy,
  ExternalLink,
  ImagePlus,
  Library,
  Loader2,
  Mic,
  Share2,
  Sparkles,
  Video,
} from 'lucide-react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Suspense, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import HeaderDynamic from '@/components/HeaderDynamic'
import Sidebar from '@/components/Sidebar'
import { AudioRecorder } from '@/components/share/AudioRecorder'
import { CameraRecorder, PhotoPicker } from '@/components/share/FaceBubblePicker'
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
import { buildShareCaption } from '@/lib/shares/caption'
import type { VideoOEmbedMetadata } from '@/lib/shares/oembed'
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

const EXPIRY_OPTIONS = [
  { value: '', labelKey: 'share.page.expiry.never' },
  { value: '1', labelKey: 'share.page.expiry.oneHour' },
  { value: '24', labelKey: 'share.page.expiry.day' },
  { value: '168', labelKey: 'share.page.expiry.week' },
]

const VIEW_LIMIT_OPTIONS = [
  { value: '', labelKey: 'share.page.viewLimit.unlimited' },
  { value: '1', labelKey: 'share.page.viewLimit.once' },
  { value: '3', labelKey: 'share.page.viewLimit.three' },
  { value: '10', labelKey: 'share.page.viewLimit.ten' },
]

/** How the sharer appears: voice only, voice + photo bubble, or camera bubble (Loom-style) */
type FaceMode = 'voice' | 'photo' | 'camera'

const FACE_MODES: Array<{ value: FaceMode; labelKey: string; icon: typeof Mic }> = [
  { value: 'voice', labelKey: 'share.face.voiceOnly', icon: Mic },
  { value: 'photo', labelKey: 'share.face.withPhoto', icon: ImagePlus },
  { value: 'camera', labelKey: 'share.face.withCamera', icon: Video },
]

const selectClass =
  'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

function SharePageInner() {
  const { t, i18n } = useTranslation()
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
  const [faceMode, setFaceMode] = useState<FaceMode>('voice')
  const [photoBlob, setPhotoBlob] = useState<Blob | null>(null)
  const [cameraBlob, setCameraBlob] = useState<Blob | null>(null)
  const [cameraDurationSec, setCameraDurationSec] = useState(0)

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
      toast({ title: t('share.page.savedToLibrary'), description: template.title })
    } else {
      const data = await res.json().catch(() => ({}))
      toast({
        title: t('share.page.saveToLibraryFailed'),
        description: data.error || t('share.page.errorStatus', { status: res.status }),
        variant: 'destructive',
      })
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const hasVoice =
      faceMode === 'camera' ? Boolean(cameraBlob) : Boolean(audioBlob || selectedTemplateUrl)
    if (!videoUrl.trim() || !hasVoice) {
      toast({
        title: t('share.page.missingInputTitle'),
        description: t('share.page.missingInputDescription'),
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
      fd.append(
        'audioDurationSec',
        String((faceMode === 'camera' ? cameraDurationSec : audioDurationSec) || 8)
      )
      if (features?.verticalCtaEnabled) {
        if (ctaLabel.trim()) fd.append('ctaLabel', ctaLabel.trim())
        if (ctaUrl.trim()) fd.append('ctaUrl', ctaUrl.trim())
      }
      if (features?.expiringPreviewsEnabled) {
        if (expiresInHours) fd.append('expiresInHours', expiresInHours)
        if (maxViews) fd.append('maxViews', maxViews)
      }
      if (parentShareId) fd.append('parentShareId', parentShareId)

      if (faceMode === 'camera' && cameraBlob) {
        // The recording's sound becomes the voice note
        const ext = cameraBlob.type.includes('mp4') ? 'mp4' : 'webm'
        fd.append('camera', cameraBlob, `camera.${ext}`)
      } else {
        if (audioBlob) {
          fd.append('audio', audioBlob, 'commentary.webm')
        } else if (selectedTemplateUrl) {
          fd.append('existingAudioUrl', selectedTemplateUrl)
        }
        if (faceMode === 'photo' && photoBlob) fd.append('photo', photoBlob, 'photo.jpg')
      }

      const res = await authFetch('/api/v1/shares', { method: 'POST', body: fd })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || t('share.page.generateError'))
      }

      const created = data as ShareResult
      setResult(created)
      toast({
        title: t('share.page.readyToastTitle'),
        description: created.assets.shareVideo
          ? t('share.page.readyToastVideo')
          : t('share.page.readyToastLink'),
      })
    } catch (err) {
      toast({
        title: t('common.error'),
        description: err instanceof Error ? err.message : t('share.page.generateFailed'),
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
                {t('share.page.planBadge', { tier: plan.planTier })}
                {plan.monthlyLimit !== null
                  ? ` · ${t('share.page.usageThisMonth', { used: plan.usedThisMonth, limit: plan.monthlyLimit })}`
                  : ''}
              </Badge>
            )}
            <h1 className='text-2xl md:text-3xl font-bold'>{t('share.page.title')}</h1>
            <p className='text-sm text-muted-foreground mt-1'>{t('share.page.subtitle')}</p>
          </div>

          {!authLoading && !user && (
            <Card className='border-primary/40'>
              <CardHeader>
                <CardTitle className='text-lg'>{t('share.page.signInTitle')}</CardTitle>
                <CardDescription>{t('share.page.signInDescription')}</CardDescription>
              </CardHeader>
              <CardContent className='flex flex-col sm:flex-row gap-2'>
                <Button asChild>
                  <Link href='/auth/login'>{t('auth.login')}</Link>
                </Button>
                <Button asChild variant='outline'>
                  <Link href='/auth/register'>{t('auth.createAccount')}</Link>
                </Button>
              </CardContent>
            </Card>
          )}

          {user && plan && !plan.canCreateShare && (
            <div className='flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm'>
              <span>{t('share.page.limitReached', { limit: plan.monthlyLimit })}</span>
              <Button asChild size='sm'>
                <Link href='/pricing'>{t('share.page.seePlans')}</Link>
              </Button>
            </div>
          )}

          {parentShareId && (
            <div className='rounded-lg border border-primary/40 bg-primary/5 px-4 py-3 text-sm'>
              {t('share.page.resharing')}
            </div>
          )}

          <form onSubmit={handleSubmit} className='space-y-6'>
            <Card>
              <CardHeader>
                <CardTitle className='text-lg'>{t('share.page.step1Title')}</CardTitle>
                <CardDescription>{t('share.page.step1Description')}</CardDescription>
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
                    {loadingOembed ? (
                      <Loader2 className='h-4 w-4 animate-spin' />
                    ) : (
                      t('share.page.load')
                    )}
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
                <CardTitle className='text-lg'>{t('share.page.step2Title')}</CardTitle>
                <CardDescription>{t('share.page.step2Description')}</CardDescription>
              </CardHeader>
              <CardContent className='space-y-4'>
                <div
                  role='radiogroup'
                  aria-label={t('share.face.modeLabel')}
                  className='grid grid-cols-3 gap-1 rounded-lg bg-muted p-1'
                >
                  {FACE_MODES.map(mode => {
                    const Icon = mode.icon
                    const active = faceMode === mode.value
                    return (
                      <button
                        key={mode.value}
                        type='button'
                        role='radio'
                        aria-checked={active}
                        onClick={() => setFaceMode(mode.value)}
                        className={`flex flex-col items-center justify-center gap-1 rounded-md px-2 py-2 text-xs font-medium transition-colors sm:flex-row sm:text-sm ${
                          active
                            ? 'bg-background text-foreground shadow-sm'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        <Icon className='h-4 w-4 shrink-0' />
                        <span>{t(mode.labelKey)}</span>
                      </button>
                    )
                  })}
                </div>

                {/* Hidden rather than removed, so switching back keeps what was recorded */}
                <div className={faceMode === 'camera' ? '' : 'hidden'}>
                  <CameraRecorder
                    key={maxAudioSeconds}
                    maxSeconds={maxAudioSeconds}
                    active={faceMode === 'camera'}
                    onRecorded={(blob, dur) => {
                      setCameraBlob(blob)
                      setCameraDurationSec(dur)
                    }}
                  />
                </div>
                <div className={faceMode === 'camera' ? 'hidden' : 'space-y-4'}>
                  <div className={faceMode === 'photo' ? '' : 'hidden'}>
                    <PhotoPicker onChange={setPhotoBlob} />
                  </div>
                  <AudioRecorder
                    key={maxAudioSeconds}
                    maxSeconds={maxAudioSeconds}
                    onAudioReady={(blob, dur) => {
                      setAudioBlob(blob)
                      setAudioDurationSec(dur)
                      if (blob) setSelectedTemplateUrl(null)
                    }}
                    onSaveToLibrary={
                      features?.voiceLibraryEnabled ? handleSaveToLibrary : undefined
                    }
                  />

                  {features && !features.voiceLibraryEnabled && (
                    <p className='text-xs text-muted-foreground'>
                      {t('share.page.voiceLibraryUpsell')}{' '}
                      <Link href='/pricing' className='underline'>
                        Pro
                      </Link>
                      .
                    </p>
                  )}

                  {features?.voiceLibraryEnabled && templates.length > 0 && (
                    <div className='space-y-2'>
                      <Label className='flex items-center gap-1.5 text-xs text-muted-foreground'>
                        <Library className='h-3.5 w-3.5' />
                        {t('share.page.pickFromLibrary')}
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
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className='text-lg'>{t('share.page.step3Title')}</CardTitle>
              </CardHeader>
              <CardContent className='space-y-3'>
                <div className='space-y-1.5'>
                  <Label>{t('share.page.previewTitle')}</Label>
                  <Input
                    value={title}
                    onChange={e => setTitle(e.target.value)}
                    placeholder={t('share.page.previewTitlePlaceholder')}
                  />
                </div>
                <div className='space-y-1.5'>
                  <Label>{t('share.page.shortNote')}</Label>
                  <Textarea
                    value={description}
                    onChange={e => setDescription(e.target.value)}
                    placeholder={t('share.page.shortNotePlaceholder')}
                    rows={2}
                  />
                </div>
                {features?.verticalCtaEnabled ? (
                  <div className='grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1'>
                    <div className='space-y-1.5'>
                      <Label>{t('share.page.ctaLabel')}</Label>
                      <Input
                        value={ctaLabel}
                        onChange={e => setCtaLabel(e.target.value)}
                        placeholder={t('share.page.ctaLabelPlaceholder')}
                      />
                    </div>
                    <div className='space-y-1.5'>
                      <Label>{t('share.page.ctaUrl')}</Label>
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
                      {t('share.page.ctaUpsell')}{' '}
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
                      <Label htmlFor='expires'>{t('share.page.expiresIn')}</Label>
                      <select
                        id='expires'
                        className={selectClass}
                        value={expiresInHours}
                        onChange={e => setExpiresInHours(e.target.value)}
                      >
                        {EXPIRY_OPTIONS.map(o => (
                          <option key={o.value} value={o.value}>
                            {t(o.labelKey)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className='space-y-1.5'>
                      <Label htmlFor='max-views'>{t('share.page.canBeOpened')}</Label>
                      <select
                        id='max-views'
                        className={selectClass}
                        value={maxViews}
                        onChange={e => setMaxViews(e.target.value)}
                      >
                        {VIEW_LIMIT_OPTIONS.map(o => (
                          <option key={o.value} value={o.value}>
                            {t(o.labelKey)}
                          </option>
                        ))}
                      </select>
                    </div>
                    {(expiresInHours || maxViews) && (
                      <p className='sm:col-span-2 text-xs text-muted-foreground'>
                        {t('share.page.privateNotice')}
                      </p>
                    )}
                  </div>
                ) : (
                  features && (
                    <p className='text-xs text-muted-foreground'>
                      {t('share.page.expiringUpsell')}{' '}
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
                  {t('share.page.preparing')}
                </>
              ) : (
                <>
                  <Sparkles className='h-4 w-4' />
                  {t('share.page.submit')}
                </>
              )}
            </Button>
          </form>

          {result && (
            <Card className='border-primary/40 bg-primary/5'>
              <CardHeader>
                <CardTitle className='text-lg flex items-center gap-2'>
                  <Share2 className='h-5 w-5 text-primary' />
                  {t('share.page.resultTitle')}
                </CardTitle>
                <CardDescription>{t('share.page.resultDescription')}</CardDescription>
              </CardHeader>
              <CardContent className='space-y-4'>
                {result.assets.shareVideo ? (
                  <ShareVideoButton
                    shortId={result.shortId}
                    caption={buildShareCaption(
                      t,
                      description.trim() || title.trim() || oembed?.title || '',
                      result.shareUrl
                    )}
                  />
                ) : (
                  <p className='text-xs text-muted-foreground'>
                    {t('share.page.externalVideoNote')}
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
                      {copied ? t('share.page.copied') : t('share.page.copy')}
                    </Button>
                    <Button asChild variant='outline' className='flex-1 sm:flex-initial'>
                      <Link href={`/v/${result.shortId}`}>
                        <ExternalLink className='h-4 w-4 mr-1.5' />
                        {t('share.page.viewPage')}
                      </Link>
                    </Button>
                  </div>
                </div>

                <p className='text-xs text-muted-foreground'>
                  {result.usedFfmpeg === false
                    ? t('share.page.previewSimplified')
                    : result.usedSourceClip
                      ? t('share.page.previewClip')
                      : t('share.page.previewThumbnail')}
                </p>

                {(result.expiresAt || result.maxViews) && (
                  <p className='text-xs text-muted-foreground'>
                    {result.expiresAt &&
                      `${t('share.page.expiresOn', {
                        date: new Date(result.expiresAt).toLocaleString(
                          i18n.language === 'en' ? 'en-US' : 'es-CO'
                        ),
                      })} `}
                    {result.maxViews && t('share.page.opensLimit', { count: result.maxViews })}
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

function SharePageFallback() {
  const { t } = useTranslation()
  return <div className='p-8 text-center text-sm'>{t('common.loading')}</div>
}

export default function SharePage() {
  return (
    <Suspense fallback={<SharePageFallback />}>
      <SharePageInner />
    </Suspense>
  )
}
