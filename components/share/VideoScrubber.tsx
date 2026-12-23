'use client'

import { Scissors } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import { MAX_FRAGMENT_SEC, MIN_FRAGMENT_SEC } from '@/lib/shares/validation'

interface VideoScrubberProps {
  title: string
  provider: string
  thumbnailUrl: string | null
  start: number
  end: number
  maxDuration?: number
  onChange: (range: { start: number; end: number }) => void
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

export function VideoScrubber({
  title,
  provider,
  thumbnailUrl,
  start,
  end,
  maxDuration = 180,
  onChange,
}: VideoScrubberProps) {
  const { t } = useTranslation()
  const handleRangeChange = (values: number[]) => {
    if (values.length !== 2) return
    const [nextStart, nextEnd] = values
    // Keep the clip between 3 and 30 seconds
    if (nextEnd - nextStart < MIN_FRAGMENT_SEC) {
      onChange({ start: nextStart, end: Math.min(maxDuration, nextStart + MIN_FRAGMENT_SEC) })
      return
    }
    if (nextEnd - nextStart > MAX_FRAGMENT_SEC) {
      onChange({ start: nextStart, end: nextStart + MAX_FRAGMENT_SEC })
      return
    }
    onChange({ start: nextStart, end: nextEnd })
  }

  return (
    <div className='space-y-3 rounded-xl border border-border bg-muted/30 p-4'>
      <div className='flex items-start gap-3'>
        {thumbnailUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={thumbnailUrl}
            alt={title}
            className='h-16 w-24 rounded-lg object-cover border border-border shrink-0'
          />
        ) : (
          <div className='h-16 w-24 rounded-lg bg-muted flex items-center justify-center text-xs text-muted-foreground shrink-0'>
            {t('share.scrubber.preview')}
          </div>
        )}
        <div className='min-w-0 flex-1'>
          <div className='flex items-center gap-2 mb-1'>
            <Badge variant='secondary' className='uppercase text-[10px]'>
              {provider}
            </Badge>
          </div>
          <p className='text-sm font-medium line-clamp-2'>{title}</p>
        </div>
      </div>

      <div className='space-y-2 pt-1'>
        <div className='flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs'>
          <Label className='flex items-center gap-1.5'>
            <Scissors className='h-3.5 w-3.5' />
            {t('share.scrubber.fragment')}
          </Label>
          <span className='font-mono text-muted-foreground'>
            {formatTime(start)} → {formatTime(end)} ({end - start}s)
          </span>
        </div>
        <Slider
          min={0}
          max={maxDuration}
          step={1}
          value={[start, end]}
          onValueChange={handleRangeChange}
        />
      </div>
    </div>
  )
}
