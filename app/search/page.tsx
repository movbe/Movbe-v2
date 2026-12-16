'use client'

import { Clock, Search, X } from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { Suspense, useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import HeaderDynamic from '@/components/HeaderDynamic'
import Sidebar from '@/components/Sidebar'
import { Button } from '@/components/ui/button'
import VideoCard from '@/components/VideoCard'
import { useAnalytics } from '@/lib/hooks/useAnalytics'
import { useSearch } from '@/lib/hooks/useSearch'
import { useAppDispatch } from '@/lib/store/hooks'
import { toggleSidebar } from '@/lib/store/slices/sidebarSlice'

function SearchContent() {
  const { t } = useTranslation()
  const searchParams = useSearchParams()
  const dispatch = useAppDispatch()
  const { trackPage, trackSearch, trackInteraction } = useAnalytics()
  const {
    query,
    results,
    loading,
    error,
    hasSearched,
    recentSearches,
    updateQuery,
    searchAndNavigate,
    removeFromRecentSearches,
    clearAllRecentSearches,
    initializeFromUrl,
  } = useSearch()

  const urlQuery = searchParams.get('q') || ''

  useEffect(() => {
    trackPage('Search Page')
  }, [trackPage])

  useEffect(() => {
    if (urlQuery) {
      initializeFromUrl(urlQuery)
      trackSearch(urlQuery, results.length)
    }
  }, [urlQuery, initializeFromUrl, trackSearch, results.length])

  const handleRecentSearch = (recentQuery: string) => {
    trackInteraction('click', 'recent_search', { query: recentQuery })
    updateQuery(recentQuery)
    searchAndNavigate(recentQuery)
  }

  const onMenuClick = () => {
    dispatch(toggleSidebar())
  }

  return (
    <div className='flex flex-col min-h-screen'>
      <HeaderDynamic onMenuClick={onMenuClick} />
      <div className='flex flex-1 pt-20'>
        <Sidebar />
        <div className='flex-1 w-full min-w-0 overflow-x-hidden overflow-y-auto md:h-auto mobile-scroll-container ios-scroll-fix'>
          <div className='p-1 xs:p-2 sm:p-4 space-y-4 pb-safe-area-inset-bottom w-full min-w-0 max-w-full'>
            {/* Búsquedas recientes */}
            {!hasSearched && recentSearches.length > 0 && (
              <div className='max-w-2xl mx-auto'>
                <div className='flex items-center justify-between gap-2 mb-3'>
                  <h3 className='text-sm font-medium text-muted-foreground min-w-0 truncate'>
                    {t('feed.search.recent')}
                  </h3>
                  <Button
                    variant='ghost'
                    size='sm'
                    onClick={clearAllRecentSearches}
                    className='text-xs flex-shrink-0'
                  >
                    {t('feed.search.clearAll')}
                  </Button>
                </div>
                <div className='space-y-2'>
                  {recentSearches.map((recentQuery, index) => (
                    <div key={index} className='flex items-center justify-between gap-2 group'>
                      <button
                        onClick={() => handleRecentSearch(recentQuery)}
                        className='flex items-center gap-2 text-sm hover:text-primary transition-colors flex-1 min-w-0 text-left'
                      >
                        <Clock className='h-4 w-4 text-muted-foreground flex-shrink-0' />
                        <span className='truncate'>{recentQuery}</span>
                      </button>
                      <Button
                        variant='ghost'
                        size='sm'
                        onClick={() => removeFromRecentSearches(recentQuery)}
                        className='sm:opacity-0 sm:group-hover:opacity-100 transition-opacity h-6 w-6 p-0 flex-shrink-0'
                        aria-label={t('feed.search.removeRecent', { query: recentQuery })}
                      >
                        <X className='h-3 w-3' />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Estado de carga */}
            {loading && (
              <div className='text-center py-8'>
                <p className='text-muted-foreground'>{t('feed.search.searching')}</p>
              </div>
            )}

            {/* Error */}
            {error && (
              <div className='text-center py-8'>
                <p className='text-destructive'>{error}</p>
              </div>
            )}

            {/* Resultados */}
            {hasSearched && !loading && !error && (
              <>
                <div className='max-w-2xl mx-auto'>
                  <p className='text-sm text-muted-foreground break-words'>
                    {results.length > 0
                      ? t('feed.search.resultsFor', {
                          count: results.length,
                          query: urlQuery || query,
                        })
                      : t('feed.search.noResultsFor', { query: urlQuery || query })}
                  </p>
                </div>

                {results.length > 0 && (
                  <div className='video-grid'>
                    {results.map(video => (
                      <div key={video.id} className='w-full min-w-0'>
                        <div className='transform transition-transform duration-200 hover:scale-105 active:scale-95 w-full'>
                          <VideoCard video={video} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {results.length === 0 && (
                  <div className='text-center py-12'>
                    <Search className='h-12 w-12 text-muted-foreground mx-auto mb-4' />
                    <p className='text-lg text-muted-foreground mb-2'>
                      {t('feed.search.noVideosFound')}
                    </p>
                    <p className='text-sm text-muted-foreground'>{t('feed.search.noVideosHint')}</p>
                  </div>
                )}
              </>
            )}

            {/* Estado inicial */}
            {!hasSearched && !loading && recentSearches.length === 0 && (
              <div className='text-center py-12'>
                <Search className='h-12 w-12 text-muted-foreground mx-auto mb-4' />
                <p className='text-lg text-muted-foreground mb-2'>{t('feed.search.emptyTitle')}</p>
                <p className='text-sm text-muted-foreground'>{t('feed.search.emptyHint')}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function SearchFallback() {
  const { t } = useTranslation()
  return (
    <div className='flex flex-col min-h-screen'>
      <div className='flex-1 flex items-center justify-center'>
        <p>{t('feed.search.loadingPage')}</p>
      </div>
    </div>
  )
}

export default function SearchPage() {
  return (
    <Suspense fallback={<SearchFallback />}>
      <SearchContent />
    </Suspense>
  )
}
