'use client'

import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { setLocale } from '@/lib/i18n'
import { isLocale } from '@/lib/i18n/config'
import { updateMyAccount } from '@/lib/services/AccountService'
import { useAppDispatch, useAppSelector } from '@/lib/store/hooks'
import { setUserProfile } from '@/lib/store/slices/authSlice'

/**
 * Keeps a signed-in user's language on their account, so it follows them to every device:
 * when the profile loads, its saved language wins over this device's; when they switch
 * language, the choice is saved to the profile.
 */
export function LocaleSync() {
  const { i18n } = useTranslation()
  const dispatch = useAppDispatch()
  const profile = useAppSelector(state => state.auth.userProfile)
  const savedLocale = profile?.locale ?? null
  const uid = profile?.uid ?? null

  // Saved language -> this device (once per sign-in / profile load)
  useEffect(() => {
    if (savedLocale && savedLocale !== i18n.language) void setLocale(i18n, savedLocale)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, savedLocale])

  // This device's choice -> saved language
  useEffect(() => {
    if (!uid) return
    const onChange = (lng: string) => {
      if (!isLocale(lng) || lng === savedLocale) return
      updateMyAccount({ locale: lng })
        .then(account => dispatch(setUserProfile(account.profile)))
        .catch(() => {
          // Not critical: the cookie still keeps the choice on this device
        })
    }
    i18n.on('languageChanged', onChange)
    return () => i18n.off('languageChanged', onChange)
  }, [i18n, uid, savedLocale, dispatch])

  return null
}
