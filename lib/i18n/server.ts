import type { TFunction } from 'i18next'
import { cookies, headers } from 'next/headers'

import { DEFAULT_LOCALE, isLocale, LOCALE_COOKIE, resolveLocale, type Locale } from './config'
import { createI18n } from './index'

/** Anything with request headers: NextRequest, Request. */
interface RequestLike {
  headers: Headers
}

function cookieFrom(cookieHeader: string | null): string | undefined {
  const match = cookieHeader?.match(new RegExp(`(?:^|;\\s*)${LOCALE_COOKIE}=([^;]+)`))
  return match?.[1]
}

/**
 * Language of a request: the saved choice (cookie), else the browser's preference, else
 * Spanish. Without an explicit request it reads Next's current one; outside any request
 * (tests, scripts) it is Spanish.
 */
export function getRequestLocale(request?: RequestLike): Locale {
  if (request) {
    return resolveLocale(
      cookieFrom(request.headers.get('cookie')),
      request.headers.get('accept-language')
    )
  }
  try {
    return resolveLocale(cookies().get(LOCALE_COOKIE)?.value, headers().get('accept-language'))
  } catch {
    return DEFAULT_LOCALE
  }
}

const instances = new Map<Locale, TFunction>()

/**
 * Translate function for server code (metadata, server components, API messages), in a
 * given language or the request's. Never throws, so it is safe in shared server helpers.
 */
export function getServerT(source?: Locale | RequestLike): TFunction {
  const locale = isLocale(source) ? source : getRequestLocale(source as RequestLike | undefined)
  let t = instances.get(locale)
  if (!t) {
    t = createI18n(locale).t
    instances.set(locale, t)
  }
  return t
}
