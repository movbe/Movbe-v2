import { Metadata } from 'next'
import { Suspense } from 'react'

import { getServerT } from '@/lib/i18n/server'
import { getVideo, listPublicVideos } from '@/lib/videos/store'

import WatchPageClient from './WatchPageClient'
import WatchPageSkeleton from './WatchPageSkeleton'

// New videos, edits and counters show right away
export const dynamic = 'force-dynamic'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>
}): Promise<Metadata> {
  const { id } = await params
  const t = getServerT()
  try {
    const video = await getVideo(id)

    if (!video) {
      return {
        title: `${t('feed.watch.meta.notFoundTitle')} | MOVBE`,
        description: t('feed.watch.meta.notFoundDescription'),
      }
    }

    const fallbackDescription = t('feed.watch.meta.byUploader', { name: video.uploaderName })
    return {
      title: `${video.title} | MOVBE`,
      description: video.description || fallbackDescription,
      openGraph: {
        title: video.title,
        description: video.description || fallbackDescription,
        images: video.thumbnailURL ? [video.thumbnailURL] : [],
        type: 'video.other',
        siteName: 'MOVBE',
      },
      twitter: {
        card: 'summary_large_image',
        title: video.title,
        description: video.description || fallbackDescription,
        images: video.thumbnailURL ? [video.thumbnailURL] : [],
      },
    }
  } catch {
    return {
      title: `${t('feed.watch.meta.errorTitle')} | MOVBE`,
      description: t('feed.watch.meta.errorDescription'),
    }
  }
}

export default async function WatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return (
    <Suspense fallback={<WatchPageSkeleton />}>
      <WatchPageContent id={id} />
    </Suspense>
  )
}

async function WatchPageContent({ id }: { id: string }) {
  try {
    const [video, allVideos] = await Promise.all([getVideo(id), listPublicVideos(10)])

    const recommendedVideos = allVideos.filter(v => v.id !== id)

    return <WatchPageClient video={video} recommendedVideos={recommendedVideos} />
  } catch {
    return <WatchPageClient video={null} recommendedVideos={[]} />
  }
}
