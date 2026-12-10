/**
 * P10 share-as-modifier: the more a share is re-shared, the more prominent its badge and
 * preview card. Purely cosmetic: it never blocks or unlocks access to anything.
 */
export function reshareBadge(count: number): string | null {
  if (count >= 20) return `🔥 Viral · re-compartido ${count} veces`
  if (count >= 5) return `⭐ Popular · re-compartido ${count} veces`
  if (count >= 1) return `Re-compartido ${count} ${count === 1 ? 'vez' : 'veces'}`
  return null
}

/** Short line for the chat preview card; only shown once a share has some traction. */
export function reshareHeadline(count: number): string | null {
  if (count >= 20) return `🔥 Viral: ${count} personas lo re-compartieron`
  if (count >= 5) return `⭐ ${count} personas lo re-compartieron`
  if (count >= 2) return `${count} personas lo re-compartieron`
  return null
}
