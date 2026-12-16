'use client'

import {
  Bookmark,
  Flag,
  Heart,
  MessageCircle,
  Mic,
  Share2,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import StarRating from '@/components/StarRating'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { Textarea } from '@/components/ui/textarea'
import { useAuth } from '@/contexts/AuthContext'
import { useAnalytics } from '@/lib/hooks/useAnalytics'
import { useToast } from '@/lib/hooks/use-toast'
import { useVideoComments, useVideoLikes, useVideo } from '@/lib/hooks/useVideoData'
import { VideoInteractionService } from '@/lib/services/VideoInteractionService'
import { useAppDispatch, useAppSelector } from '@/lib/store/hooks'
import { updateVideoInteraction } from '@/lib/store/slices/videoSlice'
import { VideoInteractionsProps } from '@/lib/types'

export function VideoInteractions({
  videoId,
  likes: _likes = 0,
  dislikes: _dislikes = 0,
  isLiked: _isLiked = false,
  isDisliked: _isDisliked = false,
  isSaved = false,
  rating = 0,
  ratingCount = 0,
  userRating = 0,
  comments: _comments = [],
  className = '',
  showComments = true,
}: VideoInteractionsProps) {
  const { t, i18n } = useTranslation()
  const dispatch = useAppDispatch()
  const { user } = useAuth()
  const router = useRouter()
  const { trackInteraction, trackCustomEvent, trackShare } = useAnalytics()
  const videoInteraction = useAppSelector(state => state.video.interactions[videoId])

  // Use video hook to get updated video data
  const { video, refetch: refetchVideo } = useVideo(videoId)

  // Use optimized hooks for data management
  const {
    comments: localComments,
    loading: commentsLoading,
    addComment: addNewComment,
  } = useVideoComments(videoId)

  const {
    likeCount: hookLikeCount,
    dislikeCount: hookDislikeCount,
    isLiked,
    isDisliked,
    loading: likesLoading,
    toggleLike,
  } = useVideoLikes(videoId)

  // Use hook data if available (from Redux cache), fallback to props
  const currentLikes = hookLikeCount || _likes
  const currentDislikes = hookDislikeCount || _dislikes

  // Use Redux state if available, otherwise use props
  const saved = videoInteraction?.saved ?? isSaved

  // Use updated video data for rating display
  const currentVideoRating = video?.rating ?? rating
  const currentRatingCount = video?.ratingCount ?? ratingCount

  const [currentUserRating, setCurrentUserRating] = useState(userRating)
  const [newComment, setNewComment] = useState('')
  const [ratingLoading, setRatingLoading] = useState(false)

  // Load user's rating on component mount
  useEffect(() => {
    const loadUserRating = async () => {
      if (user?.uid) {
        try {
          const videoInteractionService = new VideoInteractionService()
          const { rating: own } = await videoInteractionService.getInteraction(videoId)
          if (own) setCurrentUserRating(own)
        } catch {
          // Error loading rating - continue without it
        }
      }
    }

    loadUserRating()
  }, [videoId, user?.uid])
  const { toast } = useToast()

  // Data is automatically loaded by hooks, no need for manual loading

  // Initialize video interaction in Redux if not exists
  useEffect(() => {
    if (!videoInteraction) {
      dispatch(
        updateVideoInteraction({
          videoId,
          updates: {
            liked: isLiked,
            saved: isSaved,
            commentCount: localComments.length,
            likeCount: currentLikes,
            dislikeCount: currentDislikes,
            viewCount: 0,
            userLikeStatus: {
              isLiked: isLiked,
              isDisliked: isDisliked,
            },
          },
        })
      )
    }
  }, [
    videoId,
    videoInteraction,
    dispatch,
    isLiked,
    isDisliked,
    isSaved,
    localComments.length,
    currentLikes,
    currentDislikes,
  ])

  const handleLike = async () => {
    if (!user) {
      trackInteraction('login_required', 'like_button')
      toast({
        title: t('feed.interactions.loginRequired'),
        description: t('feed.interactions.loginToLike'),
        variant: 'destructive',
      })
      return
    }

    trackInteraction('click', 'like_button', { videoId, isLiked: isLiked })

    const success = await toggleLike(true)
    if (success) {
      trackCustomEvent(isLiked ? 'unlike' : 'like', 'Video Engagement', videoId, 1)
    } else {
      trackCustomEvent('like_error', 'Error', videoId)
      toast({
        title: t('common.error'),
        description: t('feed.interactions.likeError'),
        variant: 'destructive',
      })
    }
  }

  const handleDislike = async () => {
    if (!user) {
      trackInteraction('login_required', 'dislike_button')
      toast({
        title: t('feed.interactions.loginRequired'),
        description: t('feed.interactions.loginToDislike'),
        variant: 'destructive',
      })
      return
    }

    trackInteraction('click', 'dislike_button', { videoId, isDisliked: isDisliked })

    const success = await toggleLike(false)
    if (success) {
      trackCustomEvent(isDisliked ? 'un_dislike' : 'dislike', 'Video Engagement', videoId, 1)
    } else {
      trackCustomEvent('dislike_error', 'Error', videoId)
      toast({
        title: t('common.error'),
        description: t('feed.interactions.dislikeError'),
        variant: 'destructive',
      })
    }
  }

  const handleSave = () => {
    trackInteraction('click', 'save_button', { videoId, isSaved: saved })
    trackCustomEvent(saved ? 'unsave' : 'save', 'Video Engagement', videoId, 1)

    dispatch(
      updateVideoInteraction({
        videoId,
        updates: {
          saved: !saved,
        },
      })
    )

    toast({
      title: saved ? t('feed.interactions.unsavedTitle') : t('feed.interactions.savedTitle'),
      description: saved
        ? t('feed.interactions.unsavedDescription')
        : t('feed.interactions.savedDescription'),
    })
  }

  const handleShare = () => {
    trackInteraction('click', 'share_button', { videoId })
    trackShare('native_share', 'video', videoId)

    if (navigator.share) {
      navigator.share({
        title: t('feed.interactions.shareTitle'),
        url: window.location.href,
      })
    } else {
      navigator.clipboard.writeText(window.location.href)
      toast({
        title: t('feed.interactions.linkCopied'),
        description: t('feed.interactions.linkCopiedDescription'),
      })
    }
  }

  const handleRating = async (newRating: number) => {
    if (!user) {
      trackInteraction('login_required', 'rating_stars')
      toast({
        title: t('feed.interactions.loginRequired'),
        description: t('feed.interactions.loginToRate'),
        variant: 'destructive',
      })
      return
    }

    trackInteraction('rate', 'star_rating', {
      videoId,
      rating: newRating,
      previousRating: currentUserRating,
    })

    setRatingLoading(true)
    try {
      const videoInteractionService = new VideoInteractionService()
      await videoInteractionService.rateVideo(videoId, newRating)
      setCurrentUserRating(newRating)

      trackCustomEvent('video_rated', 'Video Engagement', videoId, newRating)

      // Refetch video data to get updated rating average
      await refetchVideo()

      toast({
        title: t('feed.interactions.ratingSent'),
        description: t('feed.interactions.youRated', { count: newRating }),
      })
    } catch {
      trackCustomEvent('rating_error', 'Error', videoId)
      toast({
        title: t('feed.interactions.ratingErrorTitle'),
        description: t('feed.interactions.ratingErrorDescription'),
        variant: 'destructive',
      })
    } finally {
      setRatingLoading(false)
    }
  }

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!user) {
      trackInteraction('login_required', 'comment_form')
      toast({
        title: t('feed.interactions.loginRequired'),
        description: t('feed.interactions.loginToComment'),
        variant: 'destructive',
      })
      return
    }

    if (!newComment.trim()) {
      toast({
        title: t('feed.interactions.emptyCommentTitle'),
        description: t('feed.interactions.emptyCommentDescription'),
        variant: 'destructive',
      })
      return
    }

    trackInteraction('submit', 'comment_form', { videoId, commentLength: newComment.length })

    const success = await addNewComment(newComment.trim())
    if (success) {
      trackCustomEvent('comment_added', 'Video Engagement', videoId, 1)
      setNewComment('')
      toast({
        title: t('feed.interactions.commentPostedTitle'),
        description: t('feed.interactions.commentPostedDescription'),
      })
    } else {
      trackCustomEvent('comment_error', 'Error', videoId)
      toast({
        title: t('common.error'),
        description: t('feed.interactions.commentError'),
        variant: 'destructive',
      })
    }
  }

  const handleCommentLike = (_commentId: string) => {
    if (!user) {
      toast({
        title: t('feed.interactions.loginRequired'),
        description: t('feed.interactions.loginToLikeComments'),
        variant: 'destructive',
      })
      return
    }

    // Comment likes functionality would need to be implemented in Redux
    // For now, just show a toast
    toast({
      title: t('feed.interactions.comingSoonTitle'),
      description: t('feed.interactions.commentLikesComingSoon'),
    })
  }

  const formatNumber = (num: number) => {
    if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`
    if (num >= 1000) return `${(num / 1000).toFixed(1)}K`
    return num.toString()
  }

  return (
    <div className={`space-y-6 ${className}`}>
      {/* Botones de interacción principales */}
      <Card>
        <CardContent className='p-2 sm:p-4'>
          {/* Mobile-first: Single row with scrollable buttons */}
          <div className='flex items-center gap-2 overflow-x-auto pb-2 sm:pb-0 scrollbar-hide'>
            <div className='flex items-center gap-2 flex-shrink-0'>
              <Button
                variant={user && isLiked ? 'default' : 'outline'}
                size='sm'
                onClick={handleLike}
                disabled={!user || likesLoading}
                className='flex items-center gap-1 sm:gap-2 touch-manipulation min-w-[60px] sm:min-w-[80px] h-9 sm:h-10'
                aria-label={
                  user
                    ? isLiked
                      ? t('feed.interactions.removeLike')
                      : t('feed.interactions.like')
                    : t('feed.interactions.loginToLikeShort')
                }
                title={!user ? t('feed.interactions.loginToLikeShort') : ''}
              >
                <ThumbsUp className={`h-4 w-4 ${user && isLiked ? 'fill-current' : ''}`} />
                <span className='text-xs sm:text-sm'>{formatNumber(currentLikes)}</span>
              </Button>

              <Button
                variant={user && isDisliked ? 'default' : 'outline'}
                size='sm'
                onClick={handleDislike}
                disabled={!user || likesLoading}
                className='flex items-center gap-1 sm:gap-2 touch-manipulation min-w-[60px] sm:min-w-[80px] h-9 sm:h-10'
                aria-label={
                  user ? t('feed.interactions.dislike') : t('feed.interactions.loginToDislikeShort')
                }
                title={!user ? t('feed.interactions.loginToDislikeShort') : ''}
              >
                <ThumbsDown className={`h-4 w-4 ${user && isDisliked ? 'fill-current' : ''}`} />
                <span className='text-xs sm:text-sm'>{formatNumber(currentDislikes)}</span>
              </Button>
            </div>

            <div className='flex items-center gap-2 flex-shrink-0'>
              <Button
                variant={saved ? 'default' : 'outline'}
                size='sm'
                onClick={handleSave}
                className='touch-manipulation flex items-center gap-1 sm:gap-2 h-9 sm:h-10'
                aria-label={
                  saved ? t('feed.interactions.removeFromSaved') : t('feed.interactions.addToSaved')
                }
              >
                <Bookmark className={`h-4 w-4 ${saved ? 'fill-current' : ''}`} />
                <span className='hidden xs:inline text-xs sm:text-sm'>
                  {saved ? t('feed.interactions.saved') : t('common.save')}
                </span>
              </Button>

              <Button
                variant='outline'
                size='sm'
                onClick={handleShare}
                className='flex items-center gap-1 sm:gap-2 touch-manipulation h-9 sm:h-10'
                aria-label={t('feed.interactions.shareVideo')}
              >
                <Share2 className='h-4 w-4' />
                <span className='hidden xs:inline text-xs sm:text-sm'>{t('video.share')}</span>
              </Button>

              <Button
                variant='default'
                size='sm'
                onClick={() => {
                  const watchUrl = `${window.location.origin}/watch/${videoId}`
                  router.push(`/share?url=${encodeURIComponent(watchUrl)}`)
                }}
                className='flex items-center gap-1 sm:gap-2 touch-manipulation h-9 sm:h-10'
                aria-label={t('nav.shareWithVoice')}
              >
                <Mic className='h-4 w-4' />
                <span className='hidden xs:inline text-xs sm:text-sm'>
                  {t('feed.interactions.withVoice')}
                </span>
              </Button>

              <Button
                variant='outline'
                size='sm'
                className='flex items-center gap-1 sm:gap-2 touch-manipulation h-9 sm:h-10'
                aria-label={t('feed.interactions.reportVideo')}
              >
                <Flag className='h-4 w-4' />
                <span className='hidden sm:inline text-xs sm:text-sm'>
                  {t('feed.interactions.report')}
                </span>
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Sistema de calificación por estrellas */}
      <Card>
        <CardHeader className='pb-3'>
          <div className='flex flex-col xs:flex-row xs:items-center xs:justify-between gap-2'>
            <h3 className='text-base sm:text-lg font-semibold'>
              {t('feed.interactions.ratingHeading')}
            </h3>
            <div className='flex flex-col xs:items-end gap-1'>
              {currentRatingCount && currentRatingCount > 0 && (
                <span className='text-xs text-muted-foreground'>
                  ({t('feed.interactions.ratingCount', { count: currentRatingCount })})
                </span>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent className='pt-0'>
          <div className='space-y-3 sm:space-y-4'>
            <div className='flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3'>
              <div className='flex flex-col gap-2'>
                <p className='text-xs sm:text-sm text-muted-foreground'>
                  {user ? t('feed.interactions.rateHint') : t('feed.interactions.loginToRate')}
                </p>
                {currentVideoRating > 0 && (
                  <div className='text-sm text-muted-foreground'>
                    {t('feed.interactions.averageRating')}{' '}
                    <span className='font-medium'>
                      {t('feed.interactions.stars', {
                        count: currentVideoRating,
                        value: currentVideoRating.toFixed(1),
                      })}
                    </span>
                  </div>
                )}
              </div>
              <div className='flex items-center justify-center sm:justify-start'>
                <StarRating
                  rating={user ? currentUserRating : currentVideoRating}
                  onRatingChange={user ? handleRating : undefined}
                  readonly={!user || ratingLoading}
                  size='lg'
                  showValue={!user && currentVideoRating > 0}
                  className={ratingLoading ? 'opacity-50' : ''}
                />
              </div>
            </div>
            {currentUserRating > 0 && (
              <p className='text-xs sm:text-sm text-green-600 text-center sm:text-left'>
                {t('feed.interactions.youRated', { count: currentUserRating })}
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Sección de comentarios */}
      {showComments && (
        <Card>
          <CardHeader className='pb-3'>
            <h3 className='text-base sm:text-lg font-semibold flex items-center gap-2'>
              <MessageCircle className='h-4 w-4 sm:h-5 sm:w-5' />
              {t('video.comments')} ({localComments.length})
            </h3>
          </CardHeader>
          <CardContent className='space-y-3 sm:space-y-4'>
            {/* Formulario para nuevo comentario */}
            {user ? (
              <form onSubmit={handleCommentSubmit} className='space-y-3'>
                <Textarea
                  placeholder={t('feed.interactions.commentPlaceholder')}
                  value={newComment}
                  onChange={e => setNewComment(e.target.value)}
                  rows={3}
                  aria-label={t('feed.interactions.writeComment')}
                  className='resize-none touch-manipulation'
                />
                <div className='flex justify-end'>
                  <Button
                    type='submit'
                    size='sm'
                    disabled={!newComment.trim()}
                    className='flex items-center gap-2 touch-manipulation h-9'
                  >
                    <MessageCircle className='h-4 w-4' />
                    <span className='text-sm'>{t('feed.interactions.commentButton')}</span>
                  </Button>
                </div>
              </form>
            ) : (
              <div className='p-3 sm:p-4 bg-muted/30 rounded-lg text-center'>
                <p className='text-sm text-muted-foreground'>
                  <Button variant='link' className='p-0 h-auto font-normal text-sm'>
                    {t('auth.signIn')}
                  </Button>{' '}
                  {t('feed.interactions.toCommentOnVideo')}
                </p>
              </div>
            )}

            <Separator />

            {/* Lista de comentarios */}
            <div className='space-y-3 sm:space-y-4'>
              {commentsLoading ? (
                <div className='text-center py-6 sm:py-8'>
                  <p className='text-sm sm:text-base'>{t('feed.interactions.loadingComments')}</p>
                </div>
              ) : localComments.length > 0 ? (
                localComments.map(comment => (
                  <div key={comment.id} className='flex gap-2 sm:gap-3 p-3 bg-muted/30 rounded-lg'>
                    <Avatar className='h-7 w-7 sm:h-8 sm:w-8 flex-shrink-0'>
                      <AvatarFallback className='text-xs sm:text-sm'>
                        {comment.userName.charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className='flex-1 space-y-2 min-w-0'>
                      <div className='flex flex-col xs:flex-row xs:items-center gap-1 xs:gap-2'>
                        <span className='font-semibold text-sm truncate'>{comment.userName}</span>
                        <span className='text-xs text-muted-foreground flex-shrink-0'>
                          {comment.createdAt
                            ? (() => {
                                const date = new Date(comment.createdAt)
                                const now = new Date()
                                const today = new Date(
                                  now.getFullYear(),
                                  now.getMonth(),
                                  now.getDate()
                                )
                                const commentDate = new Date(
                                  date.getFullYear(),
                                  date.getMonth(),
                                  date.getDate()
                                )

                                const time = date.toLocaleTimeString(
                                  i18n.language === 'en' ? 'en-US' : 'es-CO',
                                  {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                    hour12: false,
                                  }
                                )

                                // Today
                                if (commentDate.getTime() === today.getTime()) {
                                  return t('feed.interactions.todayAt', { time })
                                }

                                // Yesterday
                                const yesterday = new Date(today.getTime() - 24 * 60 * 60 * 1000)
                                if (commentDate.getTime() === yesterday.getTime()) {
                                  return t('feed.interactions.yesterdayAt', { time })
                                }

                                // Always show year for dates that are not today or yesterday
                                return `${date.toLocaleDateString(
                                  i18n.language === 'en' ? 'en-US' : 'es-CO'
                                )} ${time}`
                              })()
                            : t('feed.interactions.now')}
                        </span>
                      </div>
                      <p className='text-sm leading-relaxed break-words'>{comment.text}</p>
                      <div className='flex items-center gap-2'>
                        <Button
                          variant='ghost'
                          size='sm'
                          onClick={() => handleCommentLike(comment.id)}
                          disabled={!user}
                          className={`flex items-center gap-1 h-7 px-2 text-muted-foreground touch-manipulation ${
                            !user ? 'opacity-50 cursor-not-allowed' : ''
                          }`}
                          aria-label={t('feed.interactions.likeComment')}
                          title={!user ? t('feed.interactions.loginToLikeShort') : ''}
                        >
                          <Heart className='h-3 w-3' />
                          {comment.likeCount > 0 && (
                            <span className='text-xs'>{formatNumber(comment.likeCount)}</span>
                          )}
                        </Button>
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <div className='text-center py-6 sm:py-8 text-muted-foreground'>
                  <MessageCircle className='h-10 w-10 sm:h-12 sm:w-12 mx-auto mb-3 opacity-50' />
                  <p className='text-sm sm:text-base'>{t('feed.interactions.noComments')}</p>
                  <p className='text-xs sm:text-sm'>{t('feed.interactions.beFirst')}</p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
