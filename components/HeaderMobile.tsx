'use client'

import { Menu, Mic, Search, Upload, User, BarChart3, Settings, X } from 'lucide-react'
import Image from 'next/image'
import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { LanguageMenuItem } from '@/components/LanguageMenuItem'
import { NavigationLink } from '@/components/NavigationLink'
import { ThemeMenuItem } from '@/components/ThemeMenuItem'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { canViewAnalytics } from '@/lib/auth/permissions'
import { signOut } from '@/lib/auth/session'
import { useSearch } from '@/lib/hooks/useSearch'
import { useAppSelector } from '@/lib/store/hooks'

export default function HeaderMobile({
  visible = true,
  onMenuClick,
}: {
  visible?: boolean
  onMenuClick?: () => void
}) {
  const { user, userProfile, loading } = useAppSelector(state => state.auth)
  const { query, updateQuery, searchAndNavigate } = useSearch()
  const [mounted, setMounted] = useState(false)
  const [showMobileSearch, setShowMobileSearch] = useState(false)
  const [localQuery, setLocalQuery] = useState('')
  const { t } = useTranslation()

  useEffect(() => {
    setLocalQuery(query)
  }, [query])

  useEffect(() => {
    setMounted(true)
  }, [])

  const handleLogout = async () => {
    try {
      await signOut()
    } catch {
      // Error handled silently
    }
  }

  const handleMobileSearch = (e: React.FormEvent) => {
    e.preventDefault()
    if (localQuery.trim()) {
      updateQuery(localQuery)
      searchAndNavigate(localQuery)
      setShowMobileSearch(false)
    }
  }

  const handleSearchInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setLocalQuery(e.target.value)
  }

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setLocalQuery('')
      updateQuery('')
    }
  }

  const toggleMobileSearch = () => {
    setShowMobileSearch(!showMobileSearch)
  }

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 bg-background border-b transition-transform duration-300 h-16 ${visible ? 'translate-y-0' : '-translate-y-full'}`}
    >
      {/* Mobile Search Overlay */}
      {showMobileSearch && (
        <div className='absolute top-0 left-0 right-0 bg-background border-b p-4'>
          <form onSubmit={handleMobileSearch} className='flex items-center gap-2'>
            <Button
              type='button'
              variant='ghost'
              size='icon'
              onClick={toggleMobileSearch}
              className='touch-manipulation'
            >
              <X className='h-5 w-5' />
            </Button>
            <div className='flex-1 relative'>
              <Search className='absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground' />
              <Input
                placeholder={t('search.placeholder')}
                className='pl-10 touch-manipulation'
                value={localQuery}
                onChange={handleSearchInputChange}
                onKeyDown={handleInputKeyDown}
                autoFocus
              />
            </div>
          </form>
        </div>
      )}

      {/* Main Header Content */}
      <div
        className={`flex flex-nowrap items-center justify-between gap-2 px-3 h-full ${showMobileSearch ? 'hidden' : ''}`}
      >
        <div className='flex min-w-0 items-center'>
          <Button
            variant='ghost'
            size='icon'
            onClick={onMenuClick}
            className='h-9 w-9 shrink-0 touch-manipulation'
            aria-label={t('nav.menu')}
          >
            <Menu className='h-6 w-6' />
          </Button>
          <NavigationLink href='/' className='ml-1 flex min-w-0 items-center'>
            <Image
              src='/logo_black.png'
              alt='Movbe'
              width={112}
              height={32}
              className='dark:hidden w-24 h-auto'
            />
            <Image
              src='/logo_white.png'
              alt='Movbe'
              width={100}
              height={32}
              className='hidden dark:block w-24 h-auto'
            />
          </NavigationLink>
        </div>

        {/* Mobile Right Section: everything must fit on one 64px row down to 320px */}
        <div className='flex shrink-0 items-center gap-1'>
          <Button
            variant='ghost'
            size='icon'
            className='h-9 w-9 touch-manipulation'
            onClick={toggleMobileSearch}
            aria-label={t('common.search')}
          >
            <Search className='h-5 w-5' />
          </Button>
          <NavigationLink href='/share' aria-label={t('nav.shareWithVoice')}>
            <span className='inline-flex h-9 w-9 items-center justify-center rounded-full bg-primary text-primary-foreground touch-manipulation'>
              <Mic className='h-4 w-4' />
            </span>
          </NavigationLink>

          {!mounted || loading ? (
            <span className='h-9 w-9 rounded-full bg-muted' aria-hidden='true' />
          ) : user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant='ghost'
                  className='h-9 w-9 rounded-full p-0 touch-manipulation'
                  aria-label={t('nav.account')}
                >
                  <Avatar className='h-8 w-8'>
                    <AvatarImage src={user.photoURL || ''} alt={user.displayName || ''} />
                    <AvatarFallback>
                      {user.displayName ? (
                        user.displayName.charAt(0).toUpperCase()
                      ) : user.email ? (
                        user.email.charAt(0).toUpperCase()
                      ) : (
                        <User className='h-4 w-4' />
                      )}
                    </AvatarFallback>
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align='end' className='w-56'>
                <DropdownMenuLabel className='flex flex-col'>
                  <span className='truncate'>{user.displayName || t('auth.user')}</span>
                  <span className='truncate text-sm text-muted-foreground font-normal'>
                    {user.email}
                  </span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <NavigationLink href='/upload'>
                  <DropdownMenuItem>
                    <Upload className='mr-2 h-4 w-4' />
                    {t('nav.upload')}
                  </DropdownMenuItem>
                </NavigationLink>
                <NavigationLink href={`/profile/${user.uid}`}>
                  <DropdownMenuItem>
                    <User className='mr-2 h-4 w-4' />
                    {t('nav.profile')}
                  </DropdownMenuItem>
                </NavigationLink>
                {userProfile && canViewAnalytics(userProfile.role) && (
                  <NavigationLink href='/analytics'>
                    <DropdownMenuItem>
                      <BarChart3 className='mr-2 h-4 w-4' />
                      {t('nav.analytics')}
                    </DropdownMenuItem>
                  </NavigationLink>
                )}
                <NavigationLink href='/settings'>
                  <DropdownMenuItem>
                    <Settings className='mr-2 h-4 w-4' />
                    {t('nav.settings')}
                  </DropdownMenuItem>
                </NavigationLink>
                <DropdownMenuSeparator />
                <ThemeMenuItem />
                <LanguageMenuItem />
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleLogout}>{t('auth.signOut')}</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <NavigationLink href='/auth/login' aria-label={t('auth.login')}>
              <span className='inline-flex h-9 items-center gap-1.5 rounded-full border px-2.5 text-sm font-medium touch-manipulation'>
                <User className='h-4 w-4' />
                <span className='hidden min-[400px]:inline'>{t('auth.login')}</span>
              </span>
            </NavigationLink>
          )}
        </div>
      </div>
    </header>
  )
}
