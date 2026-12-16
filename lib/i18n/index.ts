import i18next, { type i18n as I18n, type TFunction } from 'i18next'

import { DEFAULT_LOCALE, LOCALE_COOKIE, type Locale } from './config'
import { resources } from './resources'

/**
 * One i18next instance per React tree (created in I18nProvider). A module-wide singleton
 * would be shared by concurrent server renders, so one visitor's language could leak
 * into another's page.
 */
export function createI18n(locale: Locale): I18n {
  const instance = i18next.createInstance()
  // No react-i18next plugin here: this file also runs in server components, and React
  // components get the instance from I18nextProvider
  instance.init({
    resources,
    lng: locale,
    fallbackLng: DEFAULT_LOCALE,
    supportedLngs: ['es', 'en'],
    initImmediate: false, // resources are bundled: init synchronously so the first render is translated
    interpolation: { escapeValue: false },
    returnNull: false,
  })
  return instance
}

let browserInstance: I18n | null = null

/** Called by I18nProvider in the browser so non-React code can translate too. */
export function registerBrowserI18n(instance: I18n) {
  browserInstance = instance
}

/**
 * Translate outside React components (services, store thunks, helpers that build
 * messages). In the browser it follows the visitor's language; elsewhere Spanish.
 */
export const translate: TFunction = ((key: string, options?: Record<string, unknown>) => {
  if (!browserInstance) browserInstance = createI18n(DEFAULT_LOCALE)
  return browserInstance.t(key, options)
}) as TFunction

/** Current language in the browser (Spanish on the server or before the provider mounts). */
export function currentLocale(): Locale {
  return (browserInstance?.language as Locale) || DEFAULT_LOCALE
}

/** Switch language: updates texts, <html lang> and the cookie the server reads. */
export async function setLocale(instance: I18n, locale: Locale) {
  await instance.changeLanguage(locale)
  if (typeof document !== 'undefined') {
    document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`
    document.documentElement.lang = locale
  }
}
