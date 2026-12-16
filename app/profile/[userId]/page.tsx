'use client'

import {
  Calendar,
  Camera,
  Eye,
  Heart,
  Play,
  Settings,
  Share2,
  Users,
  Video as VideoIcon,
} from 'lucide-react'
import Image from 'next/image'
import { useParams, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import HeaderDynamic from '@/components/HeaderDynamic'
import { NavigationLink } from '@/components/NavigationLink'
import { PageTransition } from '@/components/PageTransition'
import Sidebar from '@/components/Sidebar'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useToast } from '@/lib/hooks/use-toast'
import { changeCover } from '@/lib/services/AccountService'
import { getChannel } from '@/lib/services/ChannelService'
import { Video, VideoService } from '@/lib/services/VideoService'
import { useAppDispatch, useAppSelector } from '@/lib/store/hooks'
import { setUserProfile } from '@/lib/store/slices/authSlice'
import { toggleSidebar } from '@/lib/store/slices/sidebarSlice'
import {
  loadSubscriberCount,
  loadSubscriptionState,
  toggleSubscription,
} from '@/lib/store/slices/subscriptionSlice'

// Default profile structure. Empty name, bio and join date are shown with translated
// defaults at render time, so they follow the active language.
const defaultProfile = {
  id: '',
  name: '',
  notFound: false,
  bio: '',
  avatar: '/placeholder.svg?text=USER',
  coverImage: '/placeholder.svg?text=Cover',
  subscriberCount: 0,
  videoCount: 0,
  totalViews: 0,
  joinDate: null as string | null,
  isSubscribed: false,
  isOwnProfile: false,
  socialLinks: {
    twitter: '',
    instagram: '',
    youtube: '',
  },
}

export default function ProfilePage() {
  const { t, i18n } = useTranslation()
  const locale = i18n.language.startsWith('en') ? 'en-US' : 'es-CO'
  const params = useParams()
  const userId = params.userId as string
  const dispatch = useAppDispatch()
  const { user, userProfile, loading } = useAppSelector(state => state.auth)
  const {
    subscriberCounts,
    subscriptionStates,
    loading: subscriptionLoading,
  } = useAppSelector(state => state.subscription)
  const { toast } = useToast()
  const router = useRouter()

  // Check if this is the current user's profile
  const isOwnProfile = user?.uid === userId

  // State for profile data
  const [profileData, setProfileData] = useState(defaultProfile)
  const [profileLoading, setProfileLoading] = useState(true)

  // Load profile data when component mounts
  useEffect(() => {
    const loadProfileData = async () => {
      if (isOwnProfile && userProfile) {
        // Use current user's profile
        setProfileData({
          id: userProfile.uid,
          name: userProfile.displayName || user?.displayName || '',
          notFound: false,
          bio: '', // TODO: Add bio field to user profile
          avatar: userProfile.photoURL || user?.photoURL || '/placeholder.svg?text=USER',
          coverImage: userProfile.coverImageURL || '/placeholder.svg?text=Cover',
          subscriberCount: 0,
          videoCount: 0,
          totalViews: 0,
          joinDate: userProfile.createdAt ?? null,
          isSubscribed: false,
          isOwnProfile: true,
          socialLinks: {
            twitter: '',
            instagram: '',
            youtube: '',
          },
        })
        setProfileLoading(false)
      } else if (userId) {
        // Load other user's profile
        try {
          setProfileLoading(true)
          const otherUserProfile = (await getChannel(userId))?.profile

          if (otherUserProfile) {
            setProfileData({
              id: otherUserProfile.uid,
              name: otherUserProfile.displayName || '',
              notFound: false,
              bio: '',
              avatar: otherUserProfile.photoURL || '/placeholder.svg?text=USER',
              coverImage: otherUserProfile.coverImageURL || '/placeholder.svg?text=Cover',
              subscriberCount: 0,
              videoCount: 0,
              totalViews: 0,
              joinDate: otherUserProfile.createdAt ?? null,
              isSubscribed: false,
              isOwnProfile: false,
              socialLinks: {
                twitter: '',
                instagram: '',
                youtube: '',
              },
            })
          }
        } catch {
          // Error loading profile, set default profile with userId
          setProfileData({
            ...defaultProfile,
            id: userId,
            notFound: true,
          })
        } finally {
          setProfileLoading(false)
        }
      }
    }

    loadProfileData()
  }, [userId, isOwnProfile, userProfile, user])

  const [userVideos, setUserVideos] = useState<Video[]>([])
  const [videosLoading, setVideosLoading] = useState(true)
  const [videosError, setVideosError] = useState(false)
  const [coverImageUploading, setCoverImageUploading] = useState(false)

  // Get values from Redux store
  const subscriberCount = subscriberCounts[userId] || 0
  const subscriptionKey = `${userId}_${user?.uid}`
  const isSubscribed = subscriptionStates[subscriptionKey] || false
  const isSubscriptionLoading = subscriptionLoading[userId] || false

  // Load user videos when component mounts or userId changes
  useEffect(() => {
    const loadUserVideos = async () => {
      if (!userId) return

      try {
        setVideosLoading(true)
        setVideosError(false)
        const videoService = new VideoService()
        const videos = await videoService.getVideosByUser(userId)
        setUserVideos(videos)
      } catch {
        setVideosError(true)
      } finally {
        setVideosLoading(false)
      }
    }

    loadUserVideos()
  }, [userId])

  // Load subscription data when component mounts or userId changes
  useEffect(() => {
    if (!userId) return

    // Load subscriber count
    dispatch(loadSubscriberCount(userId))

    // Load subscription state if user is logged in and not own profile
    if (user?.uid && userId !== user.uid) {
      dispatch(loadSubscriptionState({ channelId: userId, subscriberId: user.uid }))
    }
  }, [userId, user?.uid, dispatch])

  // Show loading state while auth is loading or profile is loading
  if (loading || profileLoading) {
    return (
      <PageTransition>
        <div className='flex flex-col h-screen'>
          <HeaderDynamic onMenuClick={() => dispatch(toggleSidebar())} />
          <div className='flex flex-1 overflow-hidden pt-20'>
            <Sidebar />
            <div className='flex-1 overflow-auto bg-gradient-to-br from-background via-background to-muted/30 w-full min-w-0 overflow-x-hidden md:h-auto mobile-scroll-container ios-scroll-fix'>
              <div className='max-w-7xl mx-auto p-1 xs:p-4 sm:p-6 md:p-8 w-full min-w-0'>
                <div className='animate-pulse'>
                  <div className='h-48 sm:h-64 md:h-80 lg:h-96 bg-muted rounded-lg mb-8'></div>
                  <div className='space-y-4'>
                    <div className='h-8 bg-muted rounded w-1/3'></div>
                    <div className='h-4 bg-muted rounded w-1/2'></div>
                    <div className='h-4 bg-muted rounded w-1/4'></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </PageTransition>
    )
  }

  const displayName = profileData.notFound
    ? t('account.profile.notFound')
    : profileData.name || t('account.profile.defaultName')
  const handle = `@${
    (!profileData.notFound && profileData.name.toLowerCase().replace(/\s+/g, '')) ||
    t('account.profile.defaultHandle')
  }`
  const bio = profileData.bio || t('account.profile.defaultBio')
  const joinDate = profileData.joinDate
    ? new Date(profileData.joinDate).toLocaleDateString(locale, { year: 'numeric', month: 'long' })
    : t('account.profile.joinedRecently')
  const totalViews = userVideos.reduce((total, video) => total + (video.viewCount || 0), 0)

  const handleSubscribe = async () => {
    // If user is not logged in, redirect to login
    if (!user) {
      router.push('/auth/login')
      return
    }

    if (!userId || userId === user.uid || isSubscriptionLoading) {
      return
    }

    try {
      const result = await dispatch(
        toggleSubscription({
          channelId: userId,
          subscriberId: user.uid,
          isSubscribed,
        })
      ).unwrap()

      toast({
        title: result.isSubscribed
          ? t('account.profile.subscribedToast')
          : t('account.profile.unsubscribedToast'),
        description: result.isSubscribed
          ? t('account.profile.nowFollowing', { name: displayName })
          : t('account.profile.noLongerFollowing', { name: displayName }),
      })
    } catch {
      toast({
        title: t('common.error'),
        description: t('account.profile.subscriptionError'),
        variant: 'destructive',
      })
    }
  }

  const handleShare = () => {
    if (navigator.share) {
      navigator.share({
        title: t('account.profile.shareTitle', { name: displayName }),
        url: window.location.href,
      })
    } else {
      navigator.clipboard.writeText(window.location.href)
      toast({
        title: t('account.profile.linkCopied'),
        description: t('account.profile.linkCopiedDescription'),
      })
    }
  }

  const handleCoverImageUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file || !user) return

    setCoverImageUploading(true)

    try {
      const { profile } = await changeCover(file)
      dispatch(setUserProfile(profile))
      toast({ title: t('account.profile.coverUpdated') })
    } catch (err) {
      toast({
        title: t('account.profile.coverUploadError'),
        description: err instanceof Error ? err.message : t('account.profile.tryAgain'),
        variant: 'destructive',
      })
    } finally {
      setCoverImageUploading(false)
    }
  }

  const formatNumber = (num: number) => {
    if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`
    if (num >= 1000) return `${(num / 1000).toFixed(1)}K`
    return num.toLocaleString(locale)
  }

  const formatUploadDate = (uploadDate: string) => {
    const date = new Date(uploadDate)
    const now = new Date()
    const diffTime = Math.abs(now.getTime() - date.getTime())
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24))

    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'always' })
    if (diffDays < 7) return rtf.format(-diffDays, 'day')
    if (diffDays < 30) return rtf.format(-Math.floor(diffDays / 7), 'week')
    if (diffDays < 365) return rtf.format(-Math.floor(diffDays / 30), 'month')
    return rtf.format(-Math.floor(diffDays / 365), 'year')
  }

  const formatDuration = (seconds: number) => {
    if (!seconds) return '0:00'
    const minutes = Math.floor(seconds / 60)
    const remainingSeconds = seconds % 60
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`
  }

  return (
    <PageTransition>
      <div className='flex flex-col h-screen'>
        <HeaderDynamic onMenuClick={() => dispatch(toggleSidebar())} />
        <div className='flex flex-1 overflow-hidden pt-20'>
          <Sidebar />
          <div className='flex-1 overflow-auto bg-gradient-to-br from-background via-background to-muted/30 md:h-auto mobile-scroll-container ios-scroll-fix'>
            {/* Cover Image */}
            <div className='relative h-48 sm:h-64 md:h-80 lg:h-96'>
              <Image
                src={profileData.coverImage}
                alt={t('account.profile.coverAlt', { name: displayName })}
                fill
                className='object-cover'
              />
              <div className='absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent' />

              {/* Cover Image Upload Button - Only show for own profile */}
              {isOwnProfile && (
                <div className='absolute top-4 right-4'>
                  <input
                    type='file'
                    accept='image/*'
                    onChange={handleCoverImageUpload}
                    disabled={coverImageUploading}
                    className='hidden'
                    id='cover-upload'
                  />
                  <label
                    htmlFor='cover-upload'
                    className={`cursor-pointer inline-flex items-center justify-center rounded-lg bg-black/50 hover:bg-black/70 text-white p-3 transition-all duration-200 ${
                      coverImageUploading ? 'opacity-50 cursor-not-allowed' : ''
                    }`}
                    aria-label={t('account.profile.changeCover')}
                  >
                    {coverImageUploading ? (
                      <div className='animate-spin rounded-full h-5 w-5 border-b-2 border-white' />
                    ) : (
                      <Camera className='h-5 w-5' />
                    )}
                  </label>
                </div>
              )}

              {/* Profile Info Overlay */}
              <div className='absolute bottom-0 left-0 right-0 p-4 sm:p-6 md:p-8 touch-manipulation'>
                <div className='space-y-3 sm:space-y-0'>
                  <div className='flex flex-row items-start sm:items-end gap-3 sm:gap-4'>
                    <Avatar className='h-16 w-16 sm:h-24 sm:w-24 md:h-32 md:w-32 ring-4 ring-white/20 flex-shrink-0'>
                      <AvatarImage src={profileData.avatar} alt={displayName} />
                      <AvatarFallback className='text-lg sm:text-xl font-bold'>
                        {displayName
                          .split(' ')
                          .map(n => n[0])
                          .join('')}
                      </AvatarFallback>
                    </Avatar>

                    <div className='flex-1 text-white min-w-0'>
                      <h1 className='text-lg sm:text-3xl md:text-4xl font-bold mb-1 truncate'>
                        {displayName}
                      </h1>
                      <p className='text-sm sm:text-xl text-white/80 mb-2 truncate'>{handle}</p>
                      <div className='flex flex-wrap items-center gap-2 sm:gap-4 text-xs sm:text-sm text-white/70'>
                        <span className='flex items-center gap-1'>
                          <Users className='h-3 w-3 sm:h-4 sm:w-4' />
                          {t('account.profile.subscribers', {
                            count: subscriberCount,
                            value: formatNumber(subscriberCount),
                          })}
                        </span>
                        <span className='flex items-center gap-1'>
                          <VideoIcon className='h-3 w-3 sm:h-4 sm:w-4' />
                          {t('account.profile.videos', { count: userVideos.length })}
                        </span>
                        <span className='flex items-center gap-1'>
                          <Eye className='h-3 w-3 sm:h-4 sm:w-4' />
                          {t('account.profile.views', {
                            count: totalViews,
                            value: formatNumber(totalViews),
                          })}
                        </span>
                      </div>
                    </div>

                    <div className='hidden sm:flex gap-2 flex-wrap'>
                      {!isOwnProfile && (
                        <Button
                          onClick={handleSubscribe}
                          disabled={isSubscriptionLoading}
                          variant={isSubscribed ? 'outline' : 'default'}
                          className={`touch-manipulation min-w-[100px] ${
                            isSubscribed
                              ? 'bg-white/20 hover:bg-white/30 text-white border-white/30'
                              : 'bg-primary hover:bg-primary/90'
                          }`}
                        >
                          {isSubscriptionLoading
                            ? isSubscribed
                              ? t('account.profile.cancelling')
                              : t('account.profile.subscribing')
                            : isSubscribed
                              ? t('account.profile.subscribed')
                              : t('account.profile.subscribe')}
                        </Button>
                      )}

                      <Button
                        variant='outline'
                        size='icon'
                        onClick={handleShare}
                        className='bg-white/20 hover:bg-white/30 text-white border-white/30 touch-manipulation min-w-[44px] min-h-[44px]'
                        aria-label={t('account.profile.shareProfile')}
                      >
                        <Share2 className='h-4 w-4' />
                      </Button>

                      {isOwnProfile && (
                        <NavigationLink href='/settings'>
                          <Button
                            variant='outline'
                            size='icon'
                            className='bg-white/20 hover:bg-white/30 text-white border-white/30 touch-manipulation min-w-[44px] min-h-[44px]'
                            aria-label={t('account.profile.profileSettings')}
                          >
                            <Settings className='h-4 w-4' />
                          </Button>
                        </NavigationLink>
                      )}
                    </div>
                  </div>

                  {/* Mobile buttons row */}
                  <div className='flex sm:hidden gap-2 flex-wrap'>
                    {!isOwnProfile && (
                      <Button
                        onClick={handleSubscribe}
                        disabled={isSubscriptionLoading}
                        variant={isSubscribed ? 'outline' : 'default'}
                        size='sm'
                        className={`touch-manipulation flex-1 min-w-[100px] ${
                          isSubscribed
                            ? 'bg-white/20 hover:bg-white/30 text-white border-white/30'
                            : 'bg-primary hover:bg-primary/90'
                        }`}
                      >
                        {isSubscriptionLoading
                          ? isSubscribed
                            ? t('account.profile.cancelling')
                            : t('account.profile.subscribing')
                          : isSubscribed
                            ? t('account.profile.subscribed')
                            : t('account.profile.subscribe')}
                      </Button>
                    )}

                    <Button
                      variant='outline'
                      size='sm'
                      onClick={handleShare}
                      className='bg-white/20 hover:bg-white/30 text-white border-white/30 touch-manipulation'
                      aria-label={t('account.profile.shareProfile')}
                    >
                      <Share2 className='h-4 w-4' />
                    </Button>

                    {isOwnProfile && (
                      <NavigationLink href='/settings'>
                        <Button
                          variant='outline'
                          size='sm'
                          className='bg-white/20 hover:bg-white/30 text-white border-white/30 touch-manipulation'
                          aria-label={t('account.profile.profileSettings')}
                        >
                          <Settings className='h-4 w-4' />
                        </Button>
                      </NavigationLink>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Content */}
            <div className='max-w-7xl mx-auto p-1 xs:p-4 sm:p-6 md:p-8 w-full min-w-0'>
              <Tabs defaultValue='videos' className='space-y-6'>
                <TabsList className='grid w-full grid-cols-3 md:w-96 touch-manipulation'>
                  <TabsTrigger value='videos'>{t('account.profile.tabVideos')}</TabsTrigger>
                  <TabsTrigger value='about'>{t('account.profile.tabAbout')}</TabsTrigger>
                  <TabsTrigger value='stats'>{t('account.profile.tabStats')}</TabsTrigger>
                </TabsList>

                <TabsContent value='videos' className='space-y-4'>
                  <div className='flex flex-wrap items-center justify-between gap-2'>
                    <h2 className='text-xl font-semibold'>
                      {t('account.profile.videosHeading', { count: userVideos.length })}
                    </h2>
                    <Button variant='outline' size='sm' className='touch-manipulation'>
                      {t('account.profile.newest')}
                    </Button>
                  </div>

                  {videosLoading ? (
                    // Loading skeleton for videos
                    <div className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4 md:gap-6'>
                      {[...Array(8)].map((_, i) => (
                        <Card key={i} className='overflow-hidden'>
                          <div className='aspect-video bg-muted animate-pulse'></div>
                          <CardContent className='p-3 space-y-2'>
                            <div className='h-4 bg-muted rounded animate-pulse'></div>
                            <div className='h-3 bg-muted rounded w-3/4 animate-pulse'></div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  ) : videosError ? (
                    // Error state
                    <div className='text-center py-12'>
                      <VideoIcon className='h-12 w-12 mx-auto text-muted-foreground mb-4' />
                      <p className='text-muted-foreground'>
                        {t('account.profile.loadVideosError')}
                      </p>
                    </div>
                  ) : userVideos.length === 0 ? (
                    // Empty state
                    <div className='text-center py-12'>
                      <VideoIcon className='h-12 w-12 mx-auto text-muted-foreground mb-4' />
                      <p className='text-muted-foreground'>
                        {isOwnProfile
                          ? t('account.profile.noVideosOwn')
                          : t('account.profile.noVideosOther')}
                      </p>
                      {isOwnProfile && (
                        <NavigationLink href='/upload'>
                          <Button className='mt-4 touch-manipulation'>
                            {t('account.profile.uploadFirst')}
                          </Button>
                        </NavigationLink>
                      )}
                    </div>
                  ) : (
                    // Videos grid
                    <div className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4 md:gap-6'>
                      {userVideos.map(video => (
                        <NavigationLink key={video.id} href={`/watch/${video.id}`}>
                          <Card className='overflow-hidden hover:shadow-lg transition-all duration-200 cursor-pointer group touch-manipulation transform hover:scale-105 active:scale-95'>
                            <div className='relative aspect-video'>
                              <Image
                                src={video.thumbnailURL || '/placeholder.svg?text=Video'}
                                alt={video.title}
                                fill
                                className='object-cover group-hover:scale-105 transition-transform duration-300'
                              />
                              <div className='absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center'>
                                <Play className='h-12 w-12 text-white opacity-0 group-hover:opacity-100 transition-opacity' />
                              </div>
                              <div className='absolute bottom-2 right-2 bg-black/80 text-white text-xs px-2 py-1 rounded'>
                                {formatDuration(video.duration)}
                              </div>
                            </div>

                            <CardContent className='p-3'>
                              <h3 className='font-semibold line-clamp-2 mb-2 group-hover:text-primary transition-colors'>
                                {video.title}
                              </h3>
                              <div className='flex items-center gap-2 text-sm text-muted-foreground'>
                                <span>
                                  {t('account.profile.views', {
                                    count: video.viewCount || 0,
                                    value: formatNumber(video.viewCount || 0),
                                  })}
                                </span>
                                <span>•</span>
                                <span>{formatUploadDate(video.uploadDate)}</span>
                              </div>
                            </CardContent>
                          </Card>
                        </NavigationLink>
                      ))}
                    </div>
                  )}
                </TabsContent>

                <TabsContent value='about' className='space-y-6'>
                  <Card>
                    <CardHeader>
                      <CardTitle>{t('account.profile.description')}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className='text-muted-foreground leading-relaxed'>{bio}</p>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle>{t('account.profile.channelInfo')}</CardTitle>
                    </CardHeader>
                    <CardContent className='space-y-4'>
                      <div className='flex items-center gap-2'>
                        <Calendar className='h-4 w-4 text-muted-foreground' />
                        <span className='text-sm'>
                          {t('account.profile.joinedOn', { date: joinDate })}
                        </span>
                      </div>

                      <Separator />

                      <div>
                        <h4 className='font-semibold mb-2'>{t('account.profile.tabStats')}</h4>
                        <div className='grid grid-cols-2 md:grid-cols-3 gap-4'>
                          <div className='text-center p-3 bg-muted/30 rounded-lg'>
                            <div className='text-2xl font-bold text-primary'>
                              {formatNumber(subscriberCount)}
                            </div>
                            <div className='text-sm text-muted-foreground'>
                              {t('account.profile.subscribersLabel')}
                            </div>
                          </div>
                          <div className='text-center p-3 bg-muted/30 rounded-lg'>
                            <div className='text-2xl font-bold text-primary'>
                              {userVideos.length}
                            </div>
                            <div className='text-sm text-muted-foreground'>
                              {t('account.profile.videosLabel')}
                            </div>
                          </div>
                          <div className='text-center p-3 bg-muted/30 rounded-lg'>
                            <div className='text-2xl font-bold text-primary'>
                              {formatNumber(totalViews)}
                            </div>
                            <div className='text-sm text-muted-foreground'>
                              {t('account.profile.totalViews')}
                            </div>
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </TabsContent>

                <TabsContent value='stats' className='space-y-6'>
                  <Card>
                    <CardHeader>
                      <CardTitle className='flex items-center gap-2'>
                        <Eye className='h-5 w-5' />
                        {t('account.profile.channelPerformance')}
                      </CardTitle>
                      <CardDescription>{t('account.profile.publicStats')}</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className='grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4'>
                        <div className='text-center p-4 bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-950/30 dark:to-blue-900/30 rounded-lg'>
                          <div className='text-2xl font-bold text-blue-600'>
                            {formatNumber(
                              userVideos.reduce((sum, v) => sum + (v.viewCount || 0), 0)
                            )}
                          </div>
                          <div className='text-sm text-blue-600/70'>
                            {t('account.profile.totalViewsTitle')}
                          </div>
                        </div>

                        <div className='text-center p-4 bg-gradient-to-br from-green-50 to-green-100 dark:from-green-950/30 dark:to-green-900/30 rounded-lg'>
                          <div className='text-2xl font-bold text-green-600'>
                            {formatNumber(subscriberCount)}
                          </div>
                          <div className='text-sm text-green-600/70'>
                            {t('account.profile.subscribersLabel')}
                          </div>
                        </div>

                        <div className='text-center p-4 bg-gradient-to-br from-purple-50 to-purple-100 dark:from-purple-950/30 dark:to-purple-900/30 rounded-lg'>
                          <div className='text-2xl font-bold text-purple-600'>
                            {userVideos.length}
                          </div>
                          <div className='text-sm text-purple-600/70'>
                            {t('account.profile.videosLabel')}
                          </div>
                        </div>

                        <div className='text-center p-4 bg-gradient-to-br from-orange-50 to-orange-100 dark:from-orange-950/30 dark:to-orange-900/30 rounded-lg'>
                          <div className='text-2xl font-bold text-orange-600'>
                            {formatNumber(
                              userVideos.reduce((total, video) => total + (video.likeCount || 0), 0)
                            )}
                          </div>
                          <div className='text-sm text-orange-600/70'>
                            {t('account.profile.totalLikes')}
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle>{t('account.profile.mostPopular')}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className='space-y-3'>
                        {userVideos.length > 0 ? (
                          userVideos
                            .sort((a, b) => (b.viewCount || 0) - (a.viewCount || 0))
                            .slice(0, 3)
                            .map((video, index) => (
                              <NavigationLink key={video.id} href={`/watch/${video.id}`}>
                                <div className='flex items-center gap-3 p-3 bg-muted/30 rounded-lg cursor-pointer hover:bg-muted/50 transition-colors'>
                                  <div className='flex-shrink-0 w-8 h-8 bg-primary/10 rounded-full flex items-center justify-center'>
                                    <span className='text-sm font-bold text-primary'>
                                      #{index + 1}
                                    </span>
                                  </div>
                                  <div className='flex-1 min-w-0'>
                                    <h4 className='font-semibold text-sm truncate'>
                                      {video.title}
                                    </h4>
                                    <p className='text-xs text-muted-foreground'>
                                      {t('account.profile.views', {
                                        count: video.viewCount || 0,
                                        value: formatNumber(video.viewCount || 0),
                                      })}
                                    </p>
                                  </div>
                                  <Heart className='h-4 w-4 text-red-500' />
                                </div>
                              </NavigationLink>
                            ))
                        ) : (
                          <div className='text-center py-8'>
                            <VideoIcon className='h-12 w-12 text-muted-foreground mx-auto mb-4' />
                            <p className='text-muted-foreground'>
                              {t('account.profile.noVideosToShow')}
                            </p>
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </TabsContent>
              </Tabs>
            </div>
          </div>
        </div>
      </div>
    </PageTransition>
  )
}
