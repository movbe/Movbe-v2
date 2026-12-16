'use client'

import { TrendingUp } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ViewData } from '@/lib/types/entities/analytics'

interface AnalyticsChartsProps {
  viewData: ViewData[]
}

export default function AnalyticsCharts({ viewData }: AnalyticsChartsProps) {
  const { t, i18n } = useTranslation()
  const locale = i18n.language.startsWith('en') ? 'en-US' : 'es-CO'

  const dayFormat = new Intl.DateTimeFormat(locale, { weekday: 'short' })
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'full' })
  const chartData = viewData.slice(-7).map(data => {
    const date = new Date(data.date)
    const day = dayFormat.format(date).replace('.', '')
    return {
      key: data.date,
      day: day.charAt(0).toLocaleUpperCase(locale) + day.slice(1),
      fullDate: dateFormat.format(date),
      views: data.views,
      users: data.users,
    }
  })
  const maxViews = Math.max(...chartData.map(d => d.views), 1)
  const maxUsers = Math.max(...chartData.map(d => d.users), 1)

  const formatNumber = (num: number) => {
    if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`
    if (num >= 1000) return `${(num / 1000).toFixed(1)}K`
    return num.toLocaleString(locale)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className='flex items-center gap-2'>
          <TrendingUp className='h-5 w-5' />
          {t('account.analytics.chartTitle')}
        </CardTitle>
        <CardDescription>{t('account.analytics.chartDescription')}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className='space-y-4'>
          {chartData.map(data => (
            <div key={data.key} className='flex items-center gap-2 sm:gap-4'>
              <div className='w-8 sm:w-12 text-xs sm:text-sm font-medium'>{data.day}</div>
              <div className='flex-1 min-w-0 space-y-2'>
                <div
                  className='flex items-center gap-1 sm:gap-2'
                  title={`${data.fullDate}: ${formatNumber(data.views)} ${t('account.analytics.chartViews')}`}
                >
                  <div className='w-12 sm:w-16 text-xs truncate'>
                    {t('account.analytics.chartViews')}
                  </div>
                  <div className='flex-1 bg-muted rounded-full h-2'>
                    <div
                      className='bg-primary rounded-full h-2 transition-all'
                      style={{ width: `${Math.min((data.views / maxViews) * 100, 100)}%` }}
                    />
                  </div>
                  <div className='w-12 sm:w-16 text-xs text-right'>{formatNumber(data.views)}</div>
                </div>
                <div
                  className='flex items-center gap-1 sm:gap-2'
                  title={`${data.fullDate}: ${formatNumber(data.users)} ${t('account.analytics.chartUsers')}`}
                >
                  <div className='w-12 sm:w-16 text-xs truncate'>
                    {t('account.analytics.chartUsers')}
                  </div>
                  <div className='flex-1 bg-muted rounded-full h-2'>
                    <div
                      className='bg-blue-500 rounded-full h-2 transition-all'
                      style={{ width: `${Math.min((data.users / maxUsers) * 100, 100)}%` }}
                    />
                  </div>
                  <div className='w-12 sm:w-16 text-xs text-right'>{formatNumber(data.users)}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
