'use client'

import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useCallback } from 'react'

import { isPublicRoute } from '@/lib/publicRoutes'
import { useAppSelector } from '@/lib/store/hooks'

export function useAgeVerification() {
  const { user, userProfile, loading } = useAppSelector(state => state.auth)
  const router = useRouter()
  const pathname = usePathname()

  const navigateTo = useCallback(
    (url: string) => {
      router.push(url)
    },
    [router]
  )

  // Calculate if user needs age verification synchronously
  const needsAgeVerification = !loading && user && userProfile && !userProfile.ageVerified

  useEffect(() => {
    // Don't do anything while loading
    if (loading || !pathname) return

    // Allow access to public routes (including dynamic routes)
    if (isPublicRoute(pathname)) return

    // Must have user to proceed
    if (!user) {
      navigateTo('/auth/login')
      return
    }

    // Must have user profile to proceed
    if (!userProfile) return

    // Check age verification
    if (!userProfile.ageVerified) {
      navigateTo('/auth/verify-age')
      return
    }

    // Check if adult
    if (userProfile.isAdult === false) {
      navigateTo('/auth/login?error=underage')
      return
    }
  }, [user, userProfile, loading, pathname, router, navigateTo])

  return {
    user,
    userProfile,
    loading,
    isAgeVerified: userProfile?.ageVerified || false,
    isAdult: userProfile?.isAdult || false,
    needsAgeVerification,
  }
}
