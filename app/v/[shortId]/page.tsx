import { headers } from 'next/headers'
import Link from 'next/link'
import { notFound } from 'next/navigation'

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
    <div className='min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center px-4'>
      <div className='max-w-sm text-center space-y-3'>
        <p className='text-lg font-semibold'>{t('share.viewer.unavailableTitle')}</p>
        <p className='text-sm text-zinc-400'>
          {reason === 'expired'
            ? t('share.viewer.unavailableExpired')
            : t('share.viewer.unavailableViewLimit')}
        </p>
        <Link href='/share' className='inline-block text-xs text-cyan-400 hover:text-cyan-300'>
          {t('share.viewer.createYourOwn')}
        </Link>
      </div>
    </div>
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

  const [voiceChain, reshareCount] = await Promise.all([
    variant ? Promise.resolve([]) : getVoiceChain(share).catch(() => []),
    getReshareCount(share).catch(() => 0),
  ])

  return (
    <TapToRevealClient
      share={displayed}
      voiceChain={voiceChain}
      recipientLabel={variant?.recipientLabel ?? null}
      recipientToken={variant?.token ?? null}
      reshareCount={reshareCount}
    />
  )
}
