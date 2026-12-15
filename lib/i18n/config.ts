export const LOCALES = ['es', 'en'] as const
export type Locale = (typeof LOCALES)[number]
export const DEFAULT_LOCALE: Locale = 'es'
/** Cookie holding the visitor's chosen language; read on the server for the first render. */
export const LOCALE_COOKIE = 'movbe_locale'

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value)
}

/**
 * Chosen language (cookie) wins; otherwise the browser's preferred language
 * (Accept-Language), so English-speaking visitors get English instead of a
 * browser machine translation. Spanish when neither says anything we support.
 */
export function resolveLocale(
  cookieValue: string | null | undefined,
  acceptLanguage: string | null | undefined
): Locale {
  if (isLocale(cookieValue)) return cookieValue
  if (acceptLanguage) {
    const ranked = acceptLanguage
      .split(',')
      .map(part => {
        const [tag, ...params] = part.trim().split(';')
        const q = params.find(p => p.trim().startsWith('q='))
        return { lang: tag.trim().slice(0, 2).toLowerCase(), q: q ? Number(q.split('=')[1]) : 1 }
      })
      .filter(entry => entry.lang && !Number.isNaN(entry.q))
      .sort((a, b) => b.q - a.q)
    for (const { lang } of ranked) {
      if (isLocale(lang)) return lang
    }
  }
  return DEFAULT_LOCALE
}
