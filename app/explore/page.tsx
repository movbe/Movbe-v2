import HomePageClient from '../HomePageClient'
import { loadFeed } from '../loadFeed'

// New videos, edits and counters show right away
export const dynamic = 'force-dynamic'

export default async function ExplorePage() {
  const { videos, categories } = await loadFeed()
  return <HomePageClient initialVideos={videos} categories={categories} />
}
