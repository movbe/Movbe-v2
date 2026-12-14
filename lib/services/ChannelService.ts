import { apiJson } from '@/lib/auth/authFetch'
import type { ChannelView } from '@/lib/videos/store'

const path = (channelId: string) => `/api/v1/channels/${encodeURIComponent(channelId)}`

/** Another user's public profile and followers. Null when the user doesn't exist. */
export async function getChannel(channelId: string): Promise<ChannelView | null> {
  return apiJson<ChannelView>(path(channelId)).catch(() => null)
}

export async function setSubscribed(channelId: string, subscribed: boolean): Promise<void> {
  await apiJson(`${path(channelId)}/subscription`, subscribed ? 'PUT' : 'DELETE')
}
