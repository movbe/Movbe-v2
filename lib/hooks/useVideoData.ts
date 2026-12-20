/**
 * Custom hooks optimizados para el manejo de datos de video con Redux
 * Estos hooks encapsulan la lógica de cache, loading states y actualizaciones
 */

import { useCallback, useEffect } from 'react'

import { useAuth } from '@/contexts/AuthContext'

import { CommentService } from '../services/CommentService'
import { VideoInteractionService } from '../services/VideoInteractionService'
import { VideoService } from '../services/VideoService'
import { useAppDispatch, useAppSelector } from '../store/hooks'
import {
  setHomeVideos,
  setUserVideos,
  setVideo,
  setVideoComments,
  addComment,
  setUserLike,
  updateVideoLikeCount,
  setVideosLoading,
  setCommentsLoading,
  setInteractionLoading,
  selectHomeVideos,
  selectUserVideos,
  selectVideo,
  selectVideoComments,
  selectUserLike,
  selectIsVideosLoading,
  selectIsCommentsLoading,
  selectIsInteractionLoading,
  selectShouldRefreshHomeVideos,
  selectShouldRefreshComments,
  selectShouldRefreshUserVideos,
} from '../store/slices/videoSlice'

/**
 * Hook para manejar los videos de la página principal
 */
export const useHomeVideos = () => {
  const dispatch = useAppDispatch()
  const videos = useAppSelector(selectHomeVideos)
  const loading = useAppSelector(selectIsVideosLoading)
  const shouldRefresh = useAppSelector(selectShouldRefreshHomeVideos)
  const hasAttemptedLoad = useAppSelector(state => state.video.cache.lastFetch.home > 0)

  const fetchHomeVideos = useCallback(
    async (force = false) => {
      if (!force && !shouldRefresh) return

      try {
        dispatch(setVideosLoading(true))
        const videoService = new VideoService()
        const publicVideos = await videoService.getPublicVideos(24)
        dispatch(setHomeVideos(publicVideos))
      } catch {
        // Error handling is managed by the component
      } finally {
        dispatch(setVideosLoading(false))
      }
    },
    [dispatch, shouldRefresh]
  )

  useEffect(() => {
    if (shouldRefresh) {
      fetchHomeVideos()
    }
  }, [shouldRefresh, fetchHomeVideos])

  return {
    videos,
    loading,
    hasAttemptedLoad,
    refetch: () => fetchHomeVideos(true),
  }
}

/**
 * Hook para manejar los videos de un usuario específico
 */
export const useUserVideos = (userId: string) => {
  const dispatch = useAppDispatch()
  const videos = useAppSelector(state => selectUserVideos(state, userId))
  const shouldRefresh = useAppSelector(state => selectShouldRefreshUserVideos(state, userId))

  const fetchUserVideos = useCallback(
    async (force = false) => {
      if (!userId || (!force && !shouldRefresh)) return

      try {
        const videoService = new VideoService()
        const userVideos = await videoService.getVideosByUser(userId)
        dispatch(setUserVideos({ userId, videos: userVideos }))
      } catch {
        // Error handling is managed by the component
      }
    },
    [dispatch, userId, shouldRefresh]
  )

  useEffect(() => {
    if (shouldRefresh) {
      fetchUserVideos()
    }
  }, [shouldRefresh, fetchUserVideos])

  return {
    videos,
    refetch: () => fetchUserVideos(true),
  }
}

/**
 * Hook para manejar un video específico
 */
export const useVideo = (videoId: string) => {
  const dispatch = useAppDispatch()
  const video = useAppSelector(state => selectVideo(state, videoId))

  const fetchVideo = useCallback(async () => {
    if (!videoId) return

    try {
      const videoService = new VideoService()
      const videoData = await videoService.getVideoById(videoId)
      if (videoData) {
        // The watch page records the view; doing it here too counted it twice
        dispatch(setVideo(videoData))
      }
    } catch {
      // Error handling is managed by the component
    }
  }, [dispatch, videoId])

  useEffect(() => {
    if (!video && videoId) {
      fetchVideo()
    }
  }, [video, videoId, fetchVideo])

  return {
    video,
    refetch: fetchVideo,
  }
}

/** In-flight comment requests by video id, shared by every useVideoComments instance */
const commentRequests = new Map<string, Promise<void>>()

/**
 * Hook para manejar comentarios de video
 */
export const useVideoComments = (videoId: string) => {
  const dispatch = useAppDispatch()
  const { user } = useAuth()
  const comments = useAppSelector(state => selectVideoComments(state, videoId))
  const loading = useAppSelector(state => selectIsCommentsLoading(state, videoId))
  // True until this video's comments were fetched (also when there are none), or once stale
  const shouldRefresh = useAppSelector(state => selectShouldRefreshComments(state, videoId))

  const fetchComments = useCallback((): Promise<void> => {
    if (!videoId) return Promise.resolve()
    // The watch page and VideoInteractions both use this hook: share one request
    const pending = commentRequests.get(videoId)
    if (pending) return pending

    dispatch(setCommentsLoading({ videoId, loading: true }))
    const request = new CommentService()
      .getVideoComments(videoId)
      .catch(() => [])
      .then(videoComments => {
        // Records the fetch time even for no comments, so an empty list is not refetched
        dispatch(setVideoComments({ videoId, comments: videoComments }))
      })
      .finally(() => commentRequests.delete(videoId))
    commentRequests.set(videoId, request)
    return request
  }, [dispatch, videoId])

  const addNewComment = useCallback(
    async (text: string) => {
      if (!user?.uid || !videoId || !text.trim()) return

      try {
        const commentService = new CommentService()
        const comment = await commentService.addComment(videoId, text.trim())
        dispatch(addComment({ videoId, comment }))
        return true
      } catch {
        return false
      }
    },
    [dispatch, videoId, user]
  )

  // Fetch once per video (and again only when the cache is stale). It used to refetch while
  // the list was empty, so a video without comments looped forever: thousands of requests
  // and a tab that grew past a gigabyte.
  useEffect(() => {
    if (videoId && shouldRefresh) void fetchComments()
  }, [videoId, shouldRefresh, fetchComments])

  return {
    comments,
    loading,
    addComment: addNewComment,
    refetch: fetchComments,
  }
}

/**
 * Hook para manejar likes/dislikes de video
 */
export const useVideoLikes = (videoId: string) => {
  const dispatch = useAppDispatch()
  const { user } = useAuth()
  const video = useAppSelector(state => selectVideo(state, videoId))
  const userLike = useAppSelector(state => selectUserLike(state, videoId, user?.uid || ''))
  const loading = useAppSelector(state => selectIsInteractionLoading(state, videoId))

  const currentLikeCount = video?.likeCount || 0
  const currentDislikeCount = video?.dislikeCount || 0
  const isLiked = userLike?.isLike === true
  const isDisliked = userLike?.isLike === false

  const fetchUserLike = useCallback(async () => {
    if (!user?.uid || !videoId) return

    try {
      const videoInteractionService = new VideoInteractionService()
      const like = await videoInteractionService.getUserVideoLike(user.uid, videoId)
      dispatch(setUserLike({ videoId, like, userId: user.uid }))
    } catch {
      // Error handling is managed by the component
    }
  }, [dispatch, videoId, user?.uid])

  const toggleLike = useCallback(
    async (_isLike: boolean) => {
      if (!user?.uid || !videoId) return false

      try {
        dispatch(setInteractionLoading({ videoId, loading: true }))

        const videoInteractionService = new VideoInteractionService()
        await videoInteractionService.toggleVideoLike(user.uid, videoId, _isLike)

        // Update user like status
        const newLike = await videoInteractionService.getUserVideoLike(user.uid, videoId)
        dispatch(setUserLike({ videoId, like: newLike, userId: user.uid }))

        // Fetch updated video to get new counts
        const videoService = new VideoService()
        const updatedVideo = await videoService.getVideoById(videoId)
        if (updatedVideo) {
          dispatch(setVideo(updatedVideo))
          dispatch(
            updateVideoLikeCount({
              videoId,
              likeCount: updatedVideo.likeCount,
              dislikeCount: updatedVideo.dislikeCount,
            })
          )
        }

        return true
      } catch {
        // Error handling is managed by the component
        return false
      } finally {
        dispatch(setInteractionLoading({ videoId, loading: false }))
      }
    },
    [dispatch, videoId, user?.uid]
  )

  // Load video data regardless of user login status
  useEffect(() => {
    if (videoId && !video) {
      // Load basic video data to get like/dislike counts
      const videoService = new VideoService()
      videoService
        .getVideoById(videoId)
        .then(videoData => {
          if (videoData) {
            dispatch(setVideo(videoData))
          }
        })
        .catch(() => {
          // Error handled silently
        })
    }
  }, [videoId, video, dispatch])

  // Load user like status only if logged in
  useEffect(() => {
    if (user?.uid && videoId && !userLike) {
      fetchUserLike()
    }
  }, [user?.uid, videoId, userLike, fetchUserLike])

  return {
    likeCount: currentLikeCount,
    dislikeCount: currentDislikeCount,
    isLiked,
    isDisliked,
    loading,
    toggleLike: (isLike: boolean) => toggleLike(isLike),
    refetch: fetchUserLike,
  }
}
