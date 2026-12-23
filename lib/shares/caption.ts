import type { TFunction } from 'i18next'

/**
 * Link as people read it in a chat: no "https://" and no trailing slash. WhatsApp,
 * Telegram and iMessage still turn "movbe.com/p/abc" into a tappable link.
 */
export function displayUrl(url: string): string {
  return url.replace(/^https?:\/\//i, '').replace(/\/+$/, '')
}

/**
 * Text sent along with a shared clip (message caption or link message). Chat apps can't
 * hide a link behind words, so the link sits right after its label:
 *
 *   House in El Poblado — check out 1:20
 *
 *   ▶ See the full video: movbe.com/p/aB3dE9
 */
export function buildShareCaption(t: TFunction, message: string, url: string): string {
  const line = `▶ ${t('share.caption.seeFullVideo')}: ${displayUrl(url)}`
  const text = message.trim()
  return text ? `${text}\n\n${line}` : line
}
