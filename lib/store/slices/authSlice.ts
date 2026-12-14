import { createAsyncThunk, createSlice, PayloadAction } from '@reduxjs/toolkit'

import type { AppUser, AuthState as Identity } from '@/lib/auth/session'
import { getMyAccount } from '@/lib/services/AccountService'
import { UserProfile } from '@/lib/types/entities/user'

interface AuthState {
  user: AppUser | null
  needsSecondFactor: boolean
  userProfile: UserProfile | null
  loading: boolean
  error: string | null
}

const initialState: AuthState = {
  user: null,
  needsSecondFactor: false,
  userProfile: null,
  loading: true,
  error: null,
}

export const refreshUserProfile = createAsyncThunk(
  'auth/refreshUserProfile',
  async () => (await getMyAccount()).profile
)

/** The profile's name and photo win over the ones from sign-up or Google. */
function applyProfile(state: AuthState, profile: UserProfile | null) {
  state.userProfile = profile
  if (state.user && profile) {
    state.user.displayName = profile.displayName
    state.user.photoURL = profile.photoURL
  }
}

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setIdentity: (state, action: PayloadAction<Identity>) => {
      // Same person (e.g. a renewed token): keep the object, so pages don't reload
      if (state.user?.uid !== action.payload.user?.uid) state.user = action.payload.user
      state.needsSecondFactor = action.payload.needsSecondFactor
      if (!action.payload.user) {
        state.userProfile = null
        state.loading = false
      }
    },
    setUserProfile: (state, action: PayloadAction<UserProfile | null>) => {
      applyProfile(state, action.payload)
    },
  },
  extraReducers: builder => {
    builder
      .addCase(refreshUserProfile.pending, state => {
        state.loading = true
        state.error = null
      })
      .addCase(refreshUserProfile.fulfilled, (state, action) => {
        state.loading = false
        // Ignore the answer if they signed out meanwhile
        if (state.user?.uid === action.payload.uid) applyProfile(state, action.payload)
      })
      .addCase(refreshUserProfile.rejected, (state, action) => {
        state.loading = false
        state.error = action.error.message || 'Failed to refresh user profile'
      })
  },
})

export const { setIdentity, setUserProfile } = authSlice.actions
export default authSlice.reducer
