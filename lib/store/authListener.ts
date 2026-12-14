import { onAuthChange } from '@/lib/auth/session'

import type { AppDispatch } from './index'
import { refreshUserProfile, setIdentity } from './slices/authSlice'

/** Keeps the store in step with the Supabase session. */
export function listenToAuth(dispatch: AppDispatch): void {
  if (typeof window === 'undefined') return
  let currentUid: string | null = null

  onAuthChange(state => {
    dispatch(setIdentity(state))
    const uid = state.user?.uid ?? null
    // Supabase repeats the event when the tab regains focus and when the token is renewed;
    // reloading the profile then would blank the page
    if (uid && uid !== currentUid) dispatch(refreshUserProfile())
    currentUid = uid
  })
}
