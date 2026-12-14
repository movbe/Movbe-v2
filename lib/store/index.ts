import { configureStore } from '@reduxjs/toolkit'

import { listenToAuth } from './authListener'
import authSlice from './slices/authSlice'
import searchSlice from './slices/searchSlice'
import settingsSlice from './slices/settingsSlice'
import sidebarSlice from './slices/sidebarSlice'
import subscriptionSlice from './slices/subscriptionSlice'
import uiSlice from './slices/uiSlice'
import uploadSlice from './slices/uploadSlice'
import videoSlice from './slices/videoSlice'

export const store = configureStore({
  reducer: {
    auth: authSlice,
    search: searchSlice,
    settings: settingsSlice,
    sidebar: sidebarSlice,
    subscription: subscriptionSlice,
    ui: uiSlice,
    upload: uploadSlice,
    video: videoSlice,
  },
  middleware: getDefaultMiddleware =>
    getDefaultMiddleware({
      serializableCheck: {
        // The chosen File is kept until it is uploaded
        ignoredActions: ['upload/setSelectedFile'],
        ignoredPaths: ['upload.selectedFile'],
      },
    }),
})

listenToAuth(store.dispatch)

export type RootState = ReturnType<typeof store.getState>
export type AppDispatch = typeof store.dispatch
