'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { I18nextProvider } from 'react-i18next'

import type { Locale } from '@/lib/i18n/config'
import { createI18n, registerBrowserI18n } from '@/lib/i18n'

import { LocaleSync } from './LocaleSync'

interface I18nProviderProps {
  /** Resolved on the server from the cookie / Accept-Language, so server and browser match. */
  locale: Locale
  children: React.ReactNode
}

export function I18nProvider({ locale, children }: I18nProviderProps) {
  const [i18n] = useState(() => createI18n(locale))
  const router = useRouter()

  useEffect(() => {
    registerBrowserI18n(i18n)
    // Server-rendered parts (metadata, server components) follow the cookie: refresh them
    const onChange = (lng: string) => {
      document.documentElement.lang = lng
      router.refresh()
    }
    i18n.on('languageChanged', onChange)
    return () => i18n.off('languageChanged', onChange)
  }, [i18n, router])

  return (
    <I18nextProvider i18n={i18n}>
      <LocaleSync />
      {children}
    </I18nextProvider>
  )
}
