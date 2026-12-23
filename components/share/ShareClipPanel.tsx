'use client'

import { MessageCircle, Share2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { CopyShareLinkButton } from '@/components/share/CopyShareLinkButton'
import { ShareVideoButton } from '@/components/share/ShareVideoButton'
import { Button } from '@/components/ui/button'
import { buildShareCaption } from '@/lib/shares/caption'
import { useToast } from '@/lib/hooks/use-toast'

interface ShareClipPanelProps {
  shortId: string
  title: string
  /** The clip has a playable video file that can be sent into a chat */
  hasVideo: boolean
  /** P3: keeps the recipient's own voice note in the shared clip */
  recipientToken?: string | null
  onShared: () => void
}

/** Sends this same clip on, voice note included, without recording anything new */
export function ShareClipPanel({
  shortId,
  title,
  hasVideo,
  recipientToken,
  onShared,
}: ShareClipPanelProps) {
  const { t } = useTranslation()
  const { toast } = useToast()
  // /p/ (not /v/) is the address with the rich preview for chat apps
  const path = `/p/${shortId}${recipientToken ? `?r=${encodeURIComponent(recipientToken)}` : ''}`
  const getUrl = () => `${window.location.origin}${path}`
  const caption = () => buildShareCaption(t, title, getUrl())

  const shareOnWhatsApp = () => {
    window.open(
      `https://wa.me/?text=${encodeURIComponent(caption())}`,
      '_blank',
      'noopener,noreferrer'
    )
    onShared()
  }

  const shareNatively = async () => {
    try {
      // The url field becomes the link; the text carries the title only, or the link
      // would appear twice
      await navigator.share({ title, text: title, url: getUrl() })
      onShared()
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        toast({
          title: t('share.videoButton.shareFailedTitle'),
          description: getUrl(),
          variant: 'destructive',
        })
      }
    }
  }

  const canShareNatively = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  return (
    <div className='space-y-3 rounded-2xl border bg-muted/40 p-3 sm:p-4'>
      <p className='text-sm text-muted-foreground'>{t('share.clip.description')}</p>
      <div className='grid grid-cols-2 gap-2'>
        <Button type='button' onClick={shareOnWhatsApp} className='h-11'>
          <MessageCircle className='h-4 w-4 mr-2' />
          {t('share.clip.whatsapp')}
        </Button>
        <CopyShareLinkButton path={path} onCopied={onShared} className='h-11 bg-background' />
        {canShareNatively && (
          <Button
            type='button'
            variant='outline'
            className='col-span-2 h-11 bg-background'
            onClick={shareNatively}
          >
            <Share2 className='h-4 w-4 mr-2' />
            {t('share.clip.more')}
          </Button>
        )}
      </div>
      {hasVideo && (
        <ShareVideoButton
          shortId={shortId}
          caption={caption}
          recipientToken={recipientToken ?? undefined}
          prepareOnClick
          onShared={onShared}
        />
      )}
    </div>
  )
}
