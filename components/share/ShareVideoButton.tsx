'use client'

import { Download, Loader2, Send, Video } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { useToast } from '@/lib/hooks/use-toast'

interface ShareVideoButtonProps {
  shortId: string
  /** Text sent with the video (becomes the WhatsApp caption): message + Movbe link */
  caption: string | (() => string)
  /** P3 per-recipient variant token */
  recipientToken?: string
  /** Public pages: only download the video once the visitor asks for it */
  prepareOnClick?: boolean
  onShared?: () => void
}

/**
 * Sends the share as a real video file (fragment + original sound + sharer voice), so it
 * plays inline in WhatsApp/Telegram instead of arriving as a link card.
 *
 * The file is fetched up front: navigator.share() must run directly inside the click,
 * and browsers drop that permission if we await a download first. With `prepareOnClick`
 * the first click downloads the file and the second one sends it.
 */
export function ShareVideoButton({
  shortId,
  caption,
  recipientToken,
  prepareOnClick = false,
  onShared,
}: ShareVideoButtonProps) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const [file, setFile] = useState<File | null>(null)
  const [failed, setFailed] = useState(false)
  const [requested, setRequested] = useState(!prepareOnClick)

  useEffect(() => {
    if (!requested) return
    let cancelled = false
    setFile(null)
    setFailed(false)
    const base = `/api/v1/shares/${shortId}/video`
    const token = recipientToken ? `r=${encodeURIComponent(recipientToken)}` : ''
    const download = (url: string) =>
      fetch(url).then(res => (res.ok ? res.blob() : Promise.reject(new Error(String(res.status)))))
    // Straight from storage first; through our server if storage blocks the download (CORS)
    download(token ? `${base}?${token}` : base)
      .catch(() => download(`${base}?proxy=1${token ? `&${token}` : ''}`))
      .then(blob => {
        if (!cancelled) {
          setFile(new File([blob], `movbe-${shortId}.mp4`, { type: 'video/mp4' }))
        }
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [shortId, recipientToken, requested])

  const canShareFiles =
    file !== null &&
    typeof navigator !== 'undefined' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })

  const share = async () => {
    if (!file) {
      setRequested(true)
      return
    }
    const text = typeof caption === 'function' ? caption() : caption
    if (canShareFiles) {
      try {
        await navigator.share({ files: [file], text })
        onShared?.()
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          toast({
            title: t('share.videoButton.shareFailedTitle'),
            description: t('share.videoButton.shareFailedDescription'),
            variant: 'destructive',
          })
        }
      }
      return
    }

    // Desktop browsers without file sharing: download + copy the caption
    const url = URL.createObjectURL(file)
    const a = document.createElement('a')
    a.href = url
    a.download = file.name
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    await navigator.clipboard?.writeText(text).catch(() => {})
    onShared?.()
    toast({
      title: t('share.videoButton.downloadedTitle'),
      description: t('share.videoButton.downloadedDescription'),
    })
  }

  if (failed) {
    return <p className='text-xs text-destructive'>{t('share.videoButton.prepareFailed')}</p>
  }

  const desktopFallback = file !== null && !canShareFiles
  return (
    <div className='space-y-1.5'>
      <Button
        type='button'
        onClick={share}
        disabled={requested && !file}
        className='w-full gap-2'
        size='lg'
        variant={prepareOnClick ? 'secondary' : 'default'}
      >
        {!requested ? (
          <>
            <Video className='h-4 w-4' />
            <span>{t('share.videoButton.prepare')}</span>
          </>
        ) : !file ? (
          <>
            <Loader2 className='h-4 w-4 animate-spin' />
            <span>{t('share.videoButton.preparing')}</span>
          </>
        ) : desktopFallback ? (
          <>
            <Download className='h-4 w-4' />
            <span>{t('share.videoButton.download')}</span>
          </>
        ) : (
          <>
            <Send className='h-4 w-4' />
            <span>{t('share.videoButton.send')}</span>
          </>
        )}
      </Button>
      <p className='text-xs text-muted-foreground'>{t('share.videoButton.hint')}</p>
    </div>
  )
}
