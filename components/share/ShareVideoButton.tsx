'use client'

import { Download, Loader2, Send } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { useToast } from '@/lib/hooks/use-toast'

interface ShareVideoButtonProps {
  shortId: string
  /** Text sent with the video (becomes the WhatsApp caption): message + Movbe link */
  caption: string
  /** P3 per-recipient variant token */
  recipientToken?: string
}

/**
 * Sends the share as a real video file (fragment + original sound + sharer voice), so it
 * plays inline in WhatsApp/Telegram instead of arriving as a link card.
 *
 * The file is fetched up front: navigator.share() must run directly inside the click,
 * and browsers drop that permission if we await a download first.
 */
export function ShareVideoButton({ shortId, caption, recipientToken }: ShareVideoButtonProps) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const [file, setFile] = useState<File | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    setFile(null)
    setFailed(false)
    const query = recipientToken ? `?r=${encodeURIComponent(recipientToken)}` : ''
    fetch(`/api/v1/shares/${shortId}/video${query}`)
      .then(res => (res.ok ? res.blob() : Promise.reject(new Error(String(res.status)))))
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
  }, [shortId, recipientToken])

  const canShareFiles =
    file !== null &&
    typeof navigator !== 'undefined' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })

  const share = async () => {
    if (!file) return
    if (canShareFiles) {
      try {
        await navigator.share({ files: [file], text: caption })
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
    await navigator.clipboard?.writeText(caption).catch(() => {})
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
      <Button type='button' onClick={share} disabled={!file} className='w-full gap-2' size='lg'>
        {!file ? (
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
