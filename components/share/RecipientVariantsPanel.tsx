'use client'

import { Check, Copy, Loader2, UserPlus, Users } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AudioRecorder } from '@/components/share/AudioRecorder'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { authFetch } from '@/lib/auth/authFetch'

interface VariantRow {
  token: string
  recipientLabel: string
  opens: number
  previewViews: number
  shareUrl: string
}

/**
 * P3: per-recipient previews. Each recipient gets their own link with a personal voice
 * note over the same video fragment, and their own open counts.
 */
export function RecipientVariantsPanel({
  shortId,
  maxAudioSeconds,
}: {
  shortId: string
  maxAudioSeconds: number
}) {
  const { t } = useTranslation()
  const [variants, setVariants] = useState<VariantRow[]>([])
  const [label, setLabel] = useState('')
  const [audio, setAudio] = useState<{ blob: Blob; duration: number } | null>(null)
  const [recorderKey, setRecorderKey] = useState(0)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copiedToken, setCopiedToken] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    const res = await authFetch(`/api/v1/shares/${shortId}/variants`)
    if (res.ok) {
      const data = await res.json()
      setVariants(data.variants || [])
    }
  }, [shortId])

  useEffect(() => {
    refresh().catch(() => {})
  }, [refresh])

  const create = async () => {
    if (!label.trim() || !audio) return
    setCreating(true)
    setError(null)
    try {
      const fd = new FormData()
      fd.append('recipientLabel', label.trim())
      fd.append('audioDurationSec', String(audio.duration || 5))
      fd.append('audio', audio.blob, 'recipient.webm')
      const res = await authFetch(`/api/v1/shares/${shortId}/variants`, {
        method: 'POST',
        body: fd,
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok)
        throw new Error(data.error || t('share.page.errorStatus', { status: res.status }))
      setLabel('')
      setAudio(null)
      setRecorderKey(k => k + 1)
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : t('share.recipients.createError'))
    } finally {
      setCreating(false)
    }
  }

  const copy = async (row: VariantRow) => {
    await navigator.clipboard.writeText(row.shareUrl)
    setCopiedToken(row.token)
    setTimeout(() => setCopiedToken(null), 2000)
  }

  return (
    <div className='space-y-3 rounded-lg border p-3 bg-background'>
      <p className='text-sm font-medium flex items-center gap-1.5'>
        <Users className='h-4 w-4 text-primary' />
        {t('share.recipients.title')}
      </p>
      <p className='text-xs text-muted-foreground'>{t('share.recipients.description')}</p>

      <div className='space-y-2'>
        <Label className='text-xs'>{t('share.recipients.recipient')}</Label>
        <Input
          value={label}
          onChange={e => setLabel(e.target.value)}
          placeholder={t('share.recipients.placeholder')}
          maxLength={80}
        />
        <AudioRecorder
          key={recorderKey}
          maxSeconds={maxAudioSeconds}
          onAudioReady={(blob, duration) => setAudio(blob ? { blob, duration } : null)}
        />
        {error && <p className='text-xs text-destructive'>{error}</p>}
        <Button
          type='button'
          size='sm'
          onClick={create}
          disabled={creating || !label.trim() || !audio}
        >
          {creating ? (
            <Loader2 className='h-4 w-4 mr-1.5 animate-spin' />
          ) : (
            <UserPlus className='h-4 w-4 mr-1.5' />
          )}
          {t('share.recipients.create')}
        </Button>
      </div>

      {variants.length > 0 && (
        <ul className='space-y-1.5'>
          {variants.map(v => (
            <li
              key={v.token}
              className='flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs'
            >
              <span className='flex-1 min-w-0 truncate font-medium'>{v.recipientLabel}</span>
              <span className='text-muted-foreground shrink-0'>
                {v.opens > 0
                  ? t('share.recipients.opened', { count: v.opens })
                  : t('share.recipients.notOpened')}
              </span>
              <Button
                type='button'
                size='sm'
                variant='ghost'
                className='h-7 px-2'
                onClick={() => copy(v)}
                aria-label={t('share.recipients.copyLink', { name: v.recipientLabel })}
              >
                {copiedToken === v.token ? (
                  <Check className='h-3.5 w-3.5' />
                ) : (
                  <Copy className='h-3.5 w-3.5' />
                )}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
