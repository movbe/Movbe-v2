import type { TFunction } from 'i18next'

/**
 * P10 share-as-modifier: the more a share is re-shared, the more prominent its badge and
 * preview card. Purely cosmetic: it never blocks or unlocks access to anything.
 *
 * Used on the server (chat preview card) and in the browser (preview page), so the caller
 * passes its own translate function.
 */
export function reshareBadge(count: number, t: TFunction): string | null {
  if (count >= 20) return t('share.reshare.badgeViral', { count })
  if (count >= 5) return t('share.reshare.badgePopular', { count })
  if (count >= 1) return t('share.reshare.badge', { count })
  return null
}

/** Short line for the chat preview card; only shown once a share has some traction. */
export function reshareHeadline(count: number, t: TFunction): string | null {
  if (count >= 20) return t('share.reshare.headlineViral', { count })
  if (count >= 5) return t('share.reshare.headlinePopular', { count })
  if (count >= 2) return t('share.reshare.headline', { count })
  return null
}
