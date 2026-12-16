'use client'

import { Loader2, Wand2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { authFetch } from '@/lib/auth/authFetch'

interface Suggestion {
  start: number
  end: number
  reason: string
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

/**
 * P7: AI-suggested fragments. Suggestions are only candidates — nothing is applied until
 * the sharer picks one (human-in-the-loop keeps the sharer as the author of the fragment).
 */
export function FragmentSuggestions({
  videoUrl,
  current,
  onPick,
}: {
  videoUrl: string
  current: { start: number; end: number }
  onPick: (range: { start: number; end: number }) => void
}) {
  const { t } = useTranslation()
  const [loading, setLoading] = useState(false)
  const [suggestions, setSuggestions] = useState<Suggestion[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await authFetch('/api/v1/fragments/suggest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: videoUrl }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok)
        throw new Error(data.error || t('share.page.errorStatus', { status: res.status }))
      setSuggestions(data.suggestions || [])
    } catch (err) {
      setError(err instanceof Error ? err.message : t('share.fragments.error'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className='space-y-2'>
      <Button type='button' size='sm' variant='outline' onClick={load} disabled={loading}>
        {loading ? (
          <Loader2 className='h-4 w-4 mr-1.5 animate-spin' />
        ) : (
          <Wand2 className='h-4 w-4 mr-1.5' />
        )}
        {t('share.fragments.suggest')}
      </Button>

      {error && <p className='text-xs text-destructive'>{error}</p>}

      {suggestions && suggestions.length === 0 && (
        <p className='text-xs text-muted-foreground'>{t('share.fragments.empty')}</p>
      )}

      {suggestions && suggestions.length > 0 && (
        <div className='space-y-1.5'>
          <p className='text-xs text-muted-foreground'>{t('share.fragments.intro')}</p>
          <div className='flex flex-col gap-1.5'>
            {suggestions.map(s => {
              const active = current.start === s.start && current.end === s.end
              return (
                <button
                  key={`${s.start}-${s.end}`}
                  type='button'
                  onClick={() => onPick({ start: s.start, end: s.end })}
                  className={`text-left rounded-lg border px-3 py-2 text-xs transition-colors ${
                    active ? 'border-primary bg-primary/10' : 'hover:border-primary/50'
                  }`}
                >
                  <span className='font-medium'>
                    {formatTime(s.start)} – {formatTime(s.end)}
                  </span>
                  {s.reason && <span className='text-muted-foreground'> · {s.reason}</span>}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
