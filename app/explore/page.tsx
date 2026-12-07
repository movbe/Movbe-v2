import HomePageClient from '../HomePageClient'
import { loadFeed } from '../loadFeed'

// ISR: refresh the public feed every 5 minutes
export const revalidate = 300

export default async function ExplorePage() {
  const { videos, categories } = await loadFeed()
  return <HomePageClient initialVideos={videos} categories={categories} />
}
