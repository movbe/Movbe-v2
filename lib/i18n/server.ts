import { cookies, headers } from 'next/headers'

import { LOCALE_COOKIE, resolveLocale, type Locale } from './config'
import { createI18n } from './index'

/** Language for this request: the saved choice, else the browser's preference, else Spanish. */
export function getRequestLocale(): Locale {
  return resolveLocale(cookies().get(LOCALE_COOKIE)?.value, headers().get('accept-language'))
}

/** A translate function for server code (metadata, server components, API messages). */
export function getServerT(locale: Locale = getRequestLocale()) {
  return createI18n(locale).t
}
