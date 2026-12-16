'use client'

import {
  Clock,
  CreditCard,
  Flame,
  Gamepad2,
  Gem,
  Globe,
  Home,
  Mail,
  Music,
  ShoppingBag,
  SmilePlus,
  Sparkles,
  ThumbsUp,
  Tv,
  Upload,
  X,
} from 'lucide-react'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { NavigationLink } from '@/components/NavigationLink'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { setLocale } from '@/lib/i18n'
import type { Locale } from '@/lib/i18n/config'
import { useAppSelector, useAppDispatch } from '@/lib/store/hooks'
import {
  closeSidebar,
  setNavigating,
  setPageTransitioning,
  resetNavigation,
} from '@/lib/store/slices/sidebarSlice'

// Language names stay in their own language so anyone can find theirs
const LANGUAGES: { code: Locale; name: string }[] = [
  { code: 'es', name: 'Español' },
  { code: 'en', name: 'English' },
]

export default function Sidebar() {
  const [isVisible, setIsVisible] = useState(false)
  const [isAnimating, setIsAnimating] = useState(false)
  const { isOpen, isNavigating } = useAppSelector(state => state.sidebar)
  const dispatch = useAppDispatch()
  const pathname = usePathname()
  const { t, i18n } = useTranslation()
  // Signed-in users switch language from the account menu; visitors do it here
  const isSignedIn = useAppSelector(state => Boolean(state.auth.user))

  const onClose = () => dispatch(closeSidebar())

  // Handle route changes - reset navigation state and close sidebar
  useEffect(() => {
    dispatch(setNavigating(true))
    dispatch(closeSidebar())

    // Reset navigation state after a short delay
    const timer = setTimeout(() => {
      dispatch(setNavigating(false))
      dispatch(setPageTransitioning(false))
      dispatch(resetNavigation())
    }, 100)

    return () => clearTimeout(timer)
  }, [pathname, dispatch])

  useEffect(() => {
    if (isOpen) {
      setIsVisible(true)
      // Trigger animation after component mounts
      setTimeout(() => setIsAnimating(true), 10)
    } else {
      setIsAnimating(false)
      // Hide component after animation completes (reduced duration)
      setTimeout(() => setIsVisible(false), 400)
    }
  }, [isOpen])

  const sidebarContent = (
    <div className='p-4 space-y-4'>
      <Button variant='ghost' className='w-full justify-start' onClick={onClose}>
        <X className='mr-2 h-4 w-4' />
        {t('common.close')}
      </Button>
      <Button variant='ghost' className='w-full justify-start' asChild>
        <NavigationLink href='/'>
          <Home className='mr-2 h-4 w-4' />
          {t('nav.home')}
        </NavigationLink>
      </Button>
      <Button variant='ghost' className='w-full justify-start' asChild>
        <NavigationLink href='/waitlist'>
          <Clock className='mr-2 h-4 w-4' />
          {t('sidebar.waitlist')}
        </NavigationLink>
      </Button>
      <Button variant='ghost' className='w-full justify-start' asChild>
        <NavigationLink href='/share'>
          <Sparkles className='mr-2 h-4 w-4 text-cyan-500' />
          {t('nav.shareWithVoice')}
        </NavigationLink>
      </Button>
      <Button variant='ghost' className='w-full justify-start' asChild>
        <NavigationLink href='/upload'>
          <Upload className='mr-2 h-4 w-4' />
          {t('upload.title')}
        </NavigationLink>
      </Button>
      <Button
        variant='ghost'
        className='w-full justify-start opacity-50 cursor-not-allowed'
        disabled
      >
        <Flame className='mr-2 h-4 w-4' />
        {t('nav.trending')}
      </Button>
      <Button
        variant='ghost'
        className='w-full justify-start opacity-50 cursor-not-allowed'
        disabled
      >
        <ShoppingBag className='mr-2 h-4 w-4' />
        {t('nav.subscriptions')}
      </Button>
      <hr className='my-4' />
      <h3 className='mb-2 px-4 text-lg font-semibold tracking-tight'>{t('sidebar.categories')}</h3>
      <Button
        variant='ghost'
        className='w-full justify-start opacity-50 cursor-not-allowed'
        disabled
      >
        <Tv className='mr-2 h-4 w-4' />
        {t('categories.news')}
      </Button>
      <Button
        variant='ghost'
        className='w-full justify-start opacity-50 cursor-not-allowed'
        disabled
      >
        <Music className='mr-2 h-4 w-4' />
        {t('categories.music')}
      </Button>
      <Button
        variant='ghost'
        className='w-full justify-start opacity-50 cursor-not-allowed'
        disabled
      >
        <SmilePlus className='mr-2 h-4 w-4' />
        {t('sidebar.funnyVideos')}
      </Button>
      <Button
        variant='ghost'
        className='w-full justify-start opacity-50 cursor-not-allowed'
        disabled
      >
        <Gamepad2 className='mr-2 h-4 w-4' />
        {t('sidebar.videoGames')}
      </Button>
      <hr className='my-4' />
      <h3 className='mb-2 px-4 text-lg font-semibold tracking-tight'>{t('nav.library')}</h3>
      <Button
        variant='ghost'
        className='w-full justify-start opacity-50 cursor-not-allowed'
        disabled
      >
        <Clock className='mr-2 h-4 w-4' />
        {t('sidebar.history')}
      </Button>
      <Button
        variant='ghost'
        className='w-full justify-start opacity-50 cursor-not-allowed'
        disabled
      >
        <ThumbsUp className='mr-2 h-4 w-4' />
        {t('sidebar.likedVideos')}
      </Button>
      <hr className='my-4' />
      <Button variant='ghost' className='w-full justify-start' asChild>
        <NavigationLink href='/pricing'>
          <Gem className='mr-2 h-4 w-4 text-primary' />
          {t('sidebar.pricing')}
        </NavigationLink>
      </Button>
      <Button variant='ghost' className='w-full justify-start' asChild>
        <NavigationLink href='/billing'>
          <CreditCard className='mr-2 h-4 w-4' />
          {t('sidebar.billing')}
        </NavigationLink>
      </Button>
      <Button variant='ghost' className='w-full justify-start' asChild>
        <NavigationLink href='/waitlist'>
          <Sparkles className='mr-2 h-4 w-4 text-primary' />
          {t('sidebar.icebreakerWaitlist')}
        </NavigationLink>
      </Button>
      <Button variant='ghost' className='w-full justify-start' asChild>
        <NavigationLink href='/contact'>
          <Mail className='mr-2 h-4 w-4' />
          {t('sidebar.contact')}
        </NavigationLink>
      </Button>
      {!isSignedIn && (
        <>
          <hr className='my-4' />
          <div className='px-4'>
            <p
              id='sidebar-language-label'
              className='mb-2 flex items-center text-sm font-medium text-muted-foreground'
            >
              <Globe className='mr-2 h-4 w-4' />
              {t('sidebar.language')}
            </p>
            <div
              role='group'
              aria-labelledby='sidebar-language-label'
              className='grid grid-cols-2 gap-2'
            >
              {LANGUAGES.map(language => {
                const active = i18n.language.startsWith(language.code)
                return (
                  <Button
                    key={language.code}
                    variant={active ? 'secondary' : 'ghost'}
                    size='sm'
                    lang={language.code}
                    aria-pressed={active}
                    onClick={() => void setLocale(i18n, language.code)}
                  >
                    {language.name}
                  </Button>
                )
              })}
            </div>
          </div>
        </>
      )}
    </div>
  )

  // Don't render during navigation or if not visible
  if (!isVisible || isNavigating) return null

  return (
    <>
      {/* Overlay for both mobile and desktop */}
      <div
        className={`fixed inset-0 bg-black z-40 transition-opacity duration-500 ease-in-out ${
          isAnimating ? 'opacity-50' : 'opacity-0'
        }`}
        onClick={onClose}
      />

      {/* Sidebar - Always overlay with smooth animation */}
      <div
        role='dialog'
        aria-modal='true'
        aria-label={t('nav.menu')}
        className={`
          fixed top-0 md:top-16 left-0 w-64 max-w-[85vw] h-[100dvh] md:h-[calc(100vh-4rem)] 
          border-r bg-background z-50 
          transform transition-all duration-400 ease-out
          ${isAnimating ? 'translate-x-0 opacity-100' : '-translate-x-full opacity-90'}
        `}
      >
        <ScrollArea className='h-full'>{sidebarContent}</ScrollArea>
      </div>
    </>
  )
}
