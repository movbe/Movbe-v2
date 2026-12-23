import { headers } from 'next/headers'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { SharePageShell } from '@/components/share/SharePageShell'
import { getServerT } from '@/lib/i18n/server'
import {
  getReshareCount,
  getShareByShortId,
  getShareUnavailableReason,
  getShareVariant,
  getVoiceChain,
  recordShareEvent,
  type ShareRecord,
} from '@/lib/shares/shareStore'
import { isValidShortId } from '@/lib/shares/validation'
import { checkRateLimit, RATE_LIMITS } from '@/lib/utils/apiRateLimit'

import { TapToRevealClient } from './TapToRevealClient'

export const dynamic = 'force-dynamic'

function UnavailableView({ reason }: { reason: 'expired' | 'view_limit' }) {
  const t = getServerT()
  return (
    <SharePageShell>
      <div className='max-w-sm mx-auto py-16 text-center space-y-3'>
        <p className='text-lg font-semibold'>{t('share.viewer.unavailableTitle')}</p>
        <p className='text-sm text-muted-foreground'>
          {reason === 'expired'
            ? t('share.viewer.unavailableExpired')
            : t('share.viewer.unavailableViewLimit')}
        </p>
        <Link href='/share' className='inline-block text-xs text-primary hover:underline'>
          {t('share.viewer.createYourOwn')}
        </Link>
      </div>
    </SharePageShell>
  )
}

export default async function TapToRevealPage({
  params,
  searchParams,
}: {
  params: { shortId: string }
  searchParams: { r?: string }
}) {
  if (!isValidShortId(params.shortId)) {
    notFound()
  }
  const share = await getShareByShortId(params.shortId)
  if (!share) {
    notFound()
  }

  const unavailable = await getShareUnavailableReason(share)
  if (unavailable) {
    return <UnavailableView reason={unavailable} />
  }

  const variant = searchParams.r ? await getShareVariant(share.id, searchParams.r) : null

  // Record the open server-side (P9 view limits count these), rate limited per IP.
  const headerList = headers()
  const ip =
    headerList.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    headerList.get('x-real-ip')?.trim() ||
    'unknown'
  const rl = await checkRateLimit(RATE_LIMITS.shareEventsIp, ip)
  if (rl.allowed) {
    await recordShareEvent({
      shareId: share.id,
      eventType: 'tap',
      recipientToken: variant?.token ?? null,
      userAgent: headerList.get('user-agent') || undefined,
    }).catch(() => {})
  } else if (share.maxViews) {
    // Can't count this open, so don't show a view-limited preview
    return <UnavailableView reason='view_limit' />
  }

  // A recipient link shows that recipient's own voice note and assets
  const displayed: ShareRecord = variant
    ? {
        ...share,
        audioUrl: variant.audioUrl,
        audioDurationSec: variant.audioDurationSec,
        transcript: variant.transcript,
        assets: variant.assets,
      }
    : share

  const [chain, reshareCount] = await Promise.all([
    getVoiceChain(share).catch(() => []),
    getReshareCount(share).catch(() => 0),
  ])
  // The chain ends with this share's own voice, which carries the sender's name
  const sharerName = chain.at(-1)?.sharerName ?? null
  // A recipient link plays that recipient's own note, so it shows no chain
  const voiceChain = variant ? [] : chain

  return (
    <TapToRevealClient
      share={displayed}
      voiceChain={voiceChain}
      sharerName={sharerName}
      recipientLabel={variant?.recipientLabel ?? null}
      recipientToken={variant?.token ?? null}
      reshareCount={reshareCount}
    />
  )
}
