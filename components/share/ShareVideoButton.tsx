'use client'

import { Download, Loader2, Send } from 'lucide-react'
import { useEffect, useState } from 'react'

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
            title: 'No se pudo compartir',
            description: 'Descarga el video y envíalo manualmente.',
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
      title: 'Video descargado',
      description:
        'Arrástralo a WhatsApp Web o Telegram. El mensaje con el link ya está copiado para pegarlo como texto.',
    })
  }

  if (failed) {
    return (
      <p className='text-xs text-destructive'>
        No se pudo preparar el video para compartir. Usa el link de abajo.
      </p>
    )
  }

  const desktopFallback = file !== null && !canShareFiles
  return (
    <div className='space-y-1.5'>
      <Button type='button' onClick={share} disabled={!file} className='w-full gap-2' size='lg'>
        {!file ? (
          <>
            <Loader2 className='h-4 w-4 animate-spin' />
            <span>Preparando video…</span>
          </>
        ) : desktopFallback ? (
          <>
            <Download className='h-4 w-4' />
            <span>Descargar video para WhatsApp</span>
          </>
        ) : (
          <>
            <Send className='h-4 w-4' />
            <span>Enviar video por WhatsApp</span>
          </>
        )}
      </Button>
      <p className='text-xs text-muted-foreground'>
        Llega como un video que se reproduce dentro del chat: tu voz sobre el sonido original del
        fragmento, con el link de Movbe como texto.
      </p>
    </div>
  )
}
