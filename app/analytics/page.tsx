'use client'

import { Eye, Users, Video } from 'lucide-react'
import dynamic from 'next/dynamic'
import { useState, useEffect } from 'react'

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
const AnalyticsCharts = dynamic(() => import('./AnalyticsCharts'), {
  loading: () => (
    <div className='h-64 bg-muted rounded-lg animate-pulse flex items-center justify-center'>
      <p className='text-muted-foreground'>Cargando gráficos...</p>
    </div>
  ),
  ssr: false,
})

export default function AnalyticsPage() {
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
          <p className='mt-2 text-muted-foreground'>Verificando permisos...</p>
        </div>
      </div>
    )
  }

  // Check if user has permission to view analytics
  if (!userProfile || !canViewAnalytics(userProfile.role)) {
    return (
      <AccessDenied
        title='Acceso Restringido'
        message='Las analíticas solo están disponibles para creadores, empresas y administradores. Si eres un creador de contenido, contacta al soporte para actualizar tu cuenta.'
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
    return num.toLocaleString()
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
                    <p className='mt-2 text-muted-foreground'>Cargando analíticas...</p>
                  </div>
                </div>
              )}

              {/* Header */}
              <div className='mb-6 sm:mb-8'>
                <div className='flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4'>
                  <div>
                    <h1 className='text-3xl sm:text-4xl font-bold bg-gradient-to-r from-primary to-primary/80 bg-clip-text text-transparent'>
                      Analytics Dashboard
                    </h1>
                    <p className='text-lg text-muted-foreground mt-2'>
                      Métricas y estadísticas de la plataforma
                    </p>
                  </div>

                  <div className='flex flex-col sm:flex-row items-stretch sm:items-center gap-3'>
                    <Select value={timeRange} onValueChange={setTimeRange}>
                      <SelectTrigger className='w-full sm:w-40'>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value='24h'>Últimas 24h</SelectItem>
                        <SelectItem value='7d'>Últimos 7 días</SelectItem>
                        <SelectItem value='30d'>Últimos 30 días</SelectItem>
                        <SelectItem value='90d'>Últimos 90 días</SelectItem>
                        <SelectItem value='1y'>Último año</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              {!analyticsLoading && (
                <Tabs defaultValue='overview' className='space-y-6'>
                  <TabsList className='grid w-full grid-cols-2 gap-1 h-auto p-1'>
                    <TabsTrigger value='overview' className='text-xs sm:text-sm'>
                      Resumen
                    </TabsTrigger>
                    <TabsTrigger value='content' className='text-xs sm:text-sm'>
                      Contenido
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value='overview' className='space-y-6'>
                    {/* Métricas principales */}
                    <div className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6'>
                      <Card>
                        <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
                          <CardTitle className='text-sm font-medium'>Vistas Totales</CardTitle>
                          <Eye className='h-4 w-4 text-muted-foreground' />
                        </CardHeader>
                        <CardContent>
                          <div className='text-2xl font-bold'>
                            {formatNumber(analytics?.totalViews || 0)}
                          </div>
                          <p className='text-xs text-muted-foreground'>
                            +{formatNumber(getDailyViews())} hoy
                          </p>
                        </CardContent>
                      </Card>

                      <Card>
                        <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
                          <CardTitle className='text-sm font-medium'>Usuarios Activos</CardTitle>
                          <Users className='h-4 w-4 text-muted-foreground' />
                        </CardHeader>
                        <CardContent>
                          <div className='text-2xl font-bold'>
                            {formatNumber(getTotalActiveUsers())}
                          </div>
                          <p className='text-xs text-muted-foreground'>
                            de {formatNumber(analytics?.totalSubscribers || 0)} suscriptores
                          </p>
                        </CardContent>
                      </Card>

                      <Card>
                        <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
                          <CardTitle className='text-sm font-medium'>Videos Totales</CardTitle>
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
                        <CardTitle>Videos Más Populares</CardTitle>
                        <CardDescription>El contenido con mejor rendimiento</CardDescription>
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
                                    Duración: {formatDuration(video.durationSeconds)}
                                  </p>
                                </div>
                                <div className='text-right flex-shrink-0'>
                                  <p className='font-semibold text-sm sm:text-base'>
                                    {formatNumber(video.views)}
                                  </p>
                                  <p className='text-xs sm:text-sm text-muted-foreground'>vistas</p>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className='text-center py-8'>
                            <Video className='h-12 w-12 text-muted-foreground mx-auto mb-4' />
                            <h3 className='text-lg font-semibold mb-2'>No tienes videos subidos</h3>
                            <p className='text-muted-foreground mb-4'>
                              Sube tu primer video para ver las estadísticas aquí
                            </p>
                            <NavigationLink href='/upload'>
                              <Button>Subir Video</Button>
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
