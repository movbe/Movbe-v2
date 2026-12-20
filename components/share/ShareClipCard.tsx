'use client'

import { MessageCircle, Share2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { CopyShareLinkButton } from '@/components/share/CopyShareLinkButton'
import { ShareVideoButton } from '@/components/share/ShareVideoButton'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useToast } from '@/lib/hooks/use-toast'

interface ShareClipCardProps {
  shortId: string
  title: string
  /** The clip has a playable video file that can be sent into a chat */
  hasVideo: boolean
  /** P3: keeps the recipient's own voice note in the shared clip */
  recipientToken?: string | null
  onShared: () => void
}

/** Shares an existing voice clip as it is, without recording a new voice note */
export function ShareClipCard({
  shortId,
  title,
  hasVideo,
  recipientToken,
  onShared,
}: ShareClipCardProps) {
  const { t } = useTranslation()
  const { toast } = useToast()
  // /p/ (not /v/) is the address with the rich preview for chat apps
  const path = `/p/${shortId}${recipientToken ? `?r=${encodeURIComponent(recipientToken)}` : ''}`
  const getUrl = () => `${window.location.origin}${path}`

  const shareOnWhatsApp = () => {
    const text = encodeURIComponent(`${title}\n${getUrl()}`)
    window.open(`https://wa.me/?text=${text}`, '_blank', 'noopener,noreferrer')
    onShared()
  }

  const shareNatively = async () => {
    try {
      await navigator.share({ title, url: getUrl() })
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
    <Card>
      <CardHeader className='pb-3'>
        <CardTitle className='text-lg flex items-center gap-2'>
          <Share2 className='h-5 w-5 text-primary' />
          {t('share.clip.title')}
        </CardTitle>
        <CardDescription>{t('share.clip.description')}</CardDescription>
      </CardHeader>
      <CardContent className='space-y-3'>
        <div className='grid grid-cols-1 sm:grid-cols-2 gap-2.5'>
          <Button type='button' onClick={shareOnWhatsApp}>
            <MessageCircle className='h-4 w-4 mr-2' />
            {t('share.clip.whatsapp')}
          </Button>
          <CopyShareLinkButton path={path} onCopied={onShared} />
          {canShareNatively && (
            <Button
              type='button'
              variant='outline'
              className='sm:col-span-2'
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
            caption={() => `${title}\n${getUrl()}`}
            recipientToken={recipientToken ?? undefined}
            prepareOnClick
            onShared={onShared}
          />
        )}
      </CardContent>
    </Card>
  )
}
