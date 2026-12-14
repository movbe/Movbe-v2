'use client'

import { useAppSelector } from '@/lib/store/hooks'

/** The signed-in user and their private profile, from the store (see lib/store/authListener). */
export function useAuth() {
  const user = useAppSelector(state => state.auth.user)
  const userProfile = useAppSelector(state => state.auth.userProfile)
  const loading = useAppSelector(state => state.auth.loading)
  return { user, userProfile, loading }
}
