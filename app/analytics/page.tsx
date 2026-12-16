'use client'

import { Eye, Users, Video } from 'lucide-react'
import dynamic from 'next/dynamic'
import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import AccessDenied from '@/components/AccessDenied'
import HeaderDynamic from '@/components/HeaderDynamic'
import { NavigationLink } from '@/components/NavigationLink'
import { PageTransition } from '@/components/PageTransition'
import Sidebar from '@/components/Sidebar'
import { ShareAnalyticsPanel } from '@/components/share/ShareAnalyticsPanel'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAuth } from '@/contexts/AuthContext'
import { canViewAnalytics } from '@/lib/auth/permissions'
import { apiJson } from '@/lib/auth/authFetch'
import { useAppDispatch } from '@/lib/store/hooks'
import { toggleSidebar } from '@/lib/store/slices/sidebarSlice'
import { Analytics } from '@/lib/types/entities/analytics'

// Dynamic imports for heavy components
function ChartsLoading() {
  const { t } = useTranslation()
  return (
    <div className='h-64 bg-muted rounded-lg animate-pulse flex items-center justify-center'>
      <p className='text-muted-foreground'>{t('account.analytics.loadingCharts')}</p>
    </div>
  )
}

const AnalyticsCharts = dynamic(() => import('./AnalyticsCharts'), {
  loading: () => <ChartsLoading />,
  ssr: false,
})

const RANGES = ['24h', '7d', '30d', '90d', '1y'] as const

export default function AnalyticsPage() {
  const { t, i18n } = useTranslation()
  const numberLocale = i18n.language.startsWith('en') ? 'en-US' : 'es-CO'
  const [timeRange, setTimeRange] = useState('7d')
  const dispatch = useAppDispatch()
  const { userProfile, loading } = useAuth()
  const [analytics, setAnalytics] = useState<Analytics | null>(null)
  const viewData = analytics?.viewHistory ?? []
  const topVideos = analytics?.topVideos ?? []
  const [analyticsLoading, setAnalyticsLoading] = useState(true)

  // Load analytics data
  useEffect(() => {
    const loadAnalytics = async () => {
      if (!userProfile?.uid) return

      setAnalyticsLoading(true)
      try {
        setAnalytics(await apiJson<Analytics>(`/api/v1/me/analytics?range=${timeRange}`))
      } catch {
        // Error loading analytics data
      } finally {
        setAnalyticsLoading(false)
      }
    }

    loadAnalytics()
  }, [userProfile?.uid, timeRange])

  // Show loading state while checking authentication
  if (loading) {
    return (
      <div className='min-h-screen flex items-center justify-center'>
        <div className='text-center'>
          <div className='animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto'></div>
          <p className='mt-2 text-muted-foreground'>{t('account.analytics.checkingPermissions')}</p>
        </div>
      </div>
    )
  }

  // Check if user has permission to view analytics
  if (!userProfile || !canViewAnalytics(userProfile.role)) {
    return (
      <AccessDenied
        title={t('account.analytics.restrictedTitle')}
        message={t('account.analytics.restrictedMessage')}
      />
    )
  }

  // Helper functions for data formatting
  const getDailyViews = () => {
    if (viewData.length === 0) return 0
    return viewData[viewData.length - 1]?.views || 0
  }

  const getTotalActiveUsers = () => {
    if (viewData.length === 0) return 0
    return viewData.reduce((sum, day) => sum + day.users, 0)
  }

  const formatDuration = (seconds: number) => {
    const minutes = Math.floor(seconds / 60)
    const remainingSeconds = Math.floor(seconds % 60)
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`
  }

  const formatNumber = (num: number) => {
    if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`
    if (num >= 1000) return `${(num / 1000).toFixed(1)}K`
    return num.toLocaleString(numberLocale)
  }

  return (
    <PageTransition>
      <div className='flex flex-col h-screen'>
        <HeaderDynamic onMenuClick={() => dispatch(toggleSidebar())} />
        <div className='flex flex-1 overflow-hidden pt-20'>
          <Sidebar />
          <div className='flex-1 overflow-auto bg-gradient-to-br from-background via-background to-muted/30 p-2 sm:p-4 md:p-6 lg:p-8 md:h-auto mobile-scroll-container ios-scroll-fix'>
            <div className='max-w-7xl mx-auto'>
              {/* Loading State */}
              {analyticsLoading && (
                <div className='flex items-center justify-center py-12'>
                  <div className='text-center'>
                    <div className='animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto'></div>
                    <p className='mt-2 text-muted-foreground'>{t('account.analytics.loading')}</p>
                  </div>
                </div>
              )}

              {/* Header */}
              <div className='mb-6 sm:mb-8'>
                <div className='flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4'>
                  <div>
                    <h1 className='text-3xl sm:text-4xl font-bold bg-gradient-to-r from-primary to-primary/80 bg-clip-text text-transparent'>
                      {t('account.analytics.title')}
                    </h1>
                    <p className='text-lg text-muted-foreground mt-2'>
                      {t('account.analytics.subtitle')}
                    </p>
                  </div>

                  <div className='flex flex-col sm:flex-row items-stretch sm:items-center gap-3'>
                    <Select value={timeRange} onValueChange={setTimeRange}>
                      <SelectTrigger className='w-full sm:w-40'>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {RANGES.map(range => (
                          <SelectItem key={range} value={range}>
                            {t(`account.analytics.range${range}`)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              {!analyticsLoading && (
                <Tabs defaultValue='overview' className='space-y-6'>
                  <TabsList className='grid w-full grid-cols-2 gap-1 h-auto p-1'>
                    <TabsTrigger value='overview' className='text-xs sm:text-sm'>
                      {t('account.analytics.tabOverview')}
                    </TabsTrigger>
                    <TabsTrigger value='content' className='text-xs sm:text-sm'>
                      {t('account.analytics.tabContent')}
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value='overview' className='space-y-6'>
                    {/* Métricas principales */}
                    <div className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6'>
                      <Card>
                        <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
                          <CardTitle className='text-sm font-medium'>
                            {t('account.analytics.totalViews')}
                          </CardTitle>
                          <Eye className='h-4 w-4 text-muted-foreground' />
                        </CardHeader>
                        <CardContent>
                          <div className='text-2xl font-bold'>
                            {formatNumber(analytics?.totalViews || 0)}
                          </div>
                          <p className='text-xs text-muted-foreground'>
                            {t('account.analytics.today', { value: formatNumber(getDailyViews()) })}
                          </p>
                        </CardContent>
                      </Card>

                      <Card>
                        <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
                          <CardTitle className='text-sm font-medium'>
                            {t('account.analytics.activeUsers')}
                          </CardTitle>
                          <Users className='h-4 w-4 text-muted-foreground' />
                        </CardHeader>
                        <CardContent>
                          <div className='text-2xl font-bold'>
                            {formatNumber(getTotalActiveUsers())}
                          </div>
                          <p className='text-xs text-muted-foreground'>
                            {t('account.analytics.ofSubscribers', {
                              value: formatNumber(analytics?.totalSubscribers || 0),
                            })}
                          </p>
                        </CardContent>
                      </Card>

                      <Card>
                        <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
                          <CardTitle className='text-sm font-medium'>
                            {t('account.analytics.totalVideos')}
                          </CardTitle>
                          <Video className='h-4 w-4 text-muted-foreground' />
                        </CardHeader>
                        <CardContent>
                          <div className='text-2xl font-bold'>
                            {formatNumber(analytics?.totalVideos || 0)}
                          </div>
                        </CardContent>
                      </Card>
                    </div>

                    {/* Gráfico de tendencias */}
                    <AnalyticsCharts viewData={viewData} />
                  </TabsContent>

                  <TabsContent value='content' className='space-y-6'>
                    <Card>
                      <CardHeader>
                        <CardTitle>{t('account.analytics.topVideos')}</CardTitle>
                        <CardDescription>
                          {t('account.analytics.topVideosDescription')}
                        </CardDescription>
                      </CardHeader>
                      <CardContent>
                        {topVideos.length > 0 ? (
                          <div className='space-y-4'>
                            {topVideos.map((video, index) => (
                              <div
                                key={video.id}
                                className='flex items-start sm:items-center gap-3 sm:gap-4 p-3 bg-muted/30 rounded-lg'
                              >
                                <div className='flex-shrink-0 w-8 h-8 bg-primary/10 rounded-full flex items-center justify-center'>
                                  <span className='text-xs sm:text-sm font-bold text-primary'>
                                    #{index + 1}
                                  </span>
                                </div>
                                <div className='flex-1 min-w-0'>
                                  <h4 className='font-semibold text-sm sm:text-base truncate'>
                                    {video.title}
                                  </h4>
                                  <p className='text-xs sm:text-sm text-muted-foreground'>
                                    {t('account.analytics.duration', {
                                      value: formatDuration(video.durationSeconds),
                                    })}
                                  </p>
                                </div>
                                <div className='text-right flex-shrink-0'>
                                  <p className='font-semibold text-sm sm:text-base'>
                                    {formatNumber(video.views)}
                                  </p>
                                  <p className='text-xs sm:text-sm text-muted-foreground'>
                                    {t('account.analytics.views')}
                                  </p>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className='text-center py-8'>
                            <Video className='h-12 w-12 text-muted-foreground mx-auto mb-4' />
                            <h3 className='text-lg font-semibold mb-2'>
                              {t('account.analytics.noVideos')}
                            </h3>
                            <p className='text-muted-foreground mb-4'>
                              {t('account.analytics.noVideosDescription')}
                            </p>
                            <NavigationLink href='/upload'>
                              <Button>{t('upload.uploadButton')}</Button>
                            </NavigationLink>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </TabsContent>
                </Tabs>
              )}

              <div className='mt-6'>
                <ShareAnalyticsPanel />
              </div>
            </div>
          </div>
        </div>
      </div>
    </PageTransition>
  )
}
