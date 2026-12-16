'use client'

import { Bell, Camera, Edit, Globe, Lock, Save, Shield, Trash2, User, X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { DeleteAccountDialog } from '@/components/DeleteAccountDialog'
import HeaderDynamic from '@/components/HeaderDynamic'
import { PageTransition } from '@/components/PageTransition'
import PasswordChangeModal from '@/components/PasswordChangeModal'
import Sidebar from '@/components/Sidebar'
import TwoFactorSetup from '@/components/TwoFactorSetup'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { authErrorMessage, changePassword, usesPassword } from '@/lib/auth/session'
import { useToast } from '@/lib/hooks/use-toast'
import { setLocale } from '@/lib/i18n'
import { LOCALES, type Locale } from '@/lib/i18n/config'
import { changeAvatar, getMyAccount, updateMyAccount } from '@/lib/services/AccountService'
import { useAppDispatch, useAppSelector } from '@/lib/store/hooks'
import { setUserProfile } from '@/lib/store/slices/authSlice'
import { toggleSidebar } from '@/lib/store/slices/sidebarSlice'

const LANGUAGE_NAMES: Record<Locale, string> = { es: 'Español', en: 'English' }

export default function SettingsPage() {
  const { t, i18n } = useTranslation()
  const { user, loading: authLoading } = useAppSelector(state => state.auth)
  const dispatch = useAppDispatch()
  const router = useRouter()
  const { toast } = useToast()

  // Estados locales
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [displayName, setDisplayName] = useState('')
  const [emailNotifications, setEmailNotifications] = useState(true)
  const [pushNotifications, setPushNotifications] = useState(true)
  const [marketingEmails, setMarketingEmails] = useState(false)
  const [newVideosNotifications, setNewVideosNotifications] = useState(true)
  const [commentsNotifications, setCommentsNotifications] = useState(true)
  const [likesNotifications, setLikesNotifications] = useState(true)
  const [followersNotifications, setFollowersNotifications] = useState(true)
  const [isGoogleUser, setIsGoogleUser] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false)
  const [hasProfileChanges, setHasProfileChanges] = useState(false)
  const [originalNotifications, setOriginalNotifications] = useState({
    email: true,
    push: true,
    marketing: false,
    newVideos: true,
    comments: true,
    likes: true,
    followers: true,
  })
  const [originalDisplayName, setOriginalDisplayName] = useState('')
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false)
  const [passwordChangeLoading, setPasswordChangeLoading] = useState(false)

  const loadUserData = useCallback(async () => {
    try {
      if (!user) return

      const account = await getMyAccount()
      const currentDisplayName = account.profile.displayName || ''
      setDisplayName(currentDisplayName)
      setOriginalDisplayName(currentDisplayName)

      setIsGoogleUser(!usesPassword(user))

      const { notifications } = account
      setEmailNotifications(notifications.email)
      setPushNotifications(notifications.push)
      setMarketingEmails(notifications.marketing)
      setNewVideosNotifications(notifications.newVideos)
      setCommentsNotifications(notifications.comments)
      setLikesNotifications(notifications.likes)
      setFollowersNotifications(notifications.followers)
      setOriginalNotifications(notifications)
    } catch {
      toast({
        title: t('common.error'),
        description: t('settings.loadUserInfoError'),
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [user, toast, t])

  useEffect(() => {
    // Don't redirect if auth is still loading
    if (authLoading) return

    if (!user) {
      router.push('/auth/login')
      return
    }
    loadUserData()
  }, [user, authLoading, router, loadUserData])

  const handleAvatarChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file || !user) return

    try {
      setSaving(true)

      const { profile } = await changeAvatar(file)
      dispatch(setUserProfile(profile))
      toast({
        title: t('settings.avatarUpdated'),
        description: t('settings.avatarUpdatedSuccess'),
      })
    } catch (error) {
      toast({
        title: t('common.error'),
        description: error instanceof Error ? error.message : t('settings.avatarUpdateError'),
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  const handleSaveAll = async () => {
    if (!user) return

    setSaving(true)
    try {
      // Save profile changes if any
      if (hasProfileChanges) {
        const { profile } = await updateMyAccount({ displayName: displayName.trim() })
        dispatch(setUserProfile(profile))
        setDisplayName(profile.displayName || '')
        setOriginalDisplayName(profile.displayName || '')
        setHasProfileChanges(false)
        setIsEditing(false)
      }

      // Save notification changes if any
      if (hasUnsavedChanges) {
        const settings = {
          notifications: {
            email: emailNotifications,
            push: pushNotifications,
            marketing: marketingEmails,
            newVideos: newVideosNotifications,
            comments: commentsNotifications,
            likes: likesNotifications,
            followers: followersNotifications,
          },
        }

        await updateMyAccount(settings)
        setOriginalNotifications(settings.notifications)
        setHasUnsavedChanges(false)
      }

      toast({
        title: t('settings.changesSaved'),
        description: t('settings.changesSavedSuccess'),
      })
    } catch {
      toast({
        title: t('common.error'),
        description: t('settings.saveChangesError'),
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  const handleDisplayNameChange = (value: string) => {
    setDisplayName(value)
    setHasProfileChanges(value.trim() !== originalDisplayName)
  }

  const handleNotificationChange = (type: string, value: boolean) => {
    if (type === 'email') setEmailNotifications(value)
    if (type === 'push') setPushNotifications(value)
    if (type === 'marketing') setMarketingEmails(value)
    if (type === 'newVideos') setNewVideosNotifications(value)
    if (type === 'comments') setCommentsNotifications(value)
    if (type === 'likes') setLikesNotifications(value)
    if (type === 'followers') setFollowersNotifications(value)

    setHasUnsavedChanges(true)
  }

  const handleCancelChanges = () => {
    // Reset profile changes
    setDisplayName(originalDisplayName)
    setHasProfileChanges(false)
    setIsEditing(false)

    // Reset notification changes
    setEmailNotifications(originalNotifications.email)
    setPushNotifications(originalNotifications.push)
    setMarketingEmails(originalNotifications.marketing)
    setNewVideosNotifications(originalNotifications.newVideos)
    setCommentsNotifications(originalNotifications.comments)
    setLikesNotifications(originalNotifications.likes)
    setFollowersNotifications(originalNotifications.followers)
    setHasUnsavedChanges(false)
  }

  const hasAnyChanges = hasUnsavedChanges || hasProfileChanges

  const handlePasswordChange = async (currentPassword: string, newPassword: string) => {
    if (!user) return

    setPasswordChangeLoading(true)
    try {
      await changePassword(user, currentPassword, newPassword)
      toast({ title: t('settings.passwordChanged') })
    } catch (error) {
      const description = authErrorMessage(error)
      toast({ title: t('common.error'), description, variant: 'destructive' })
      // Re-throw so the modal stays open
      throw new Error(description)
    } finally {
      setPasswordChangeLoading(false)
    }
  }

  if (loading || authLoading) {
    return (
      <div className='flex flex-col h-screen'>
        <HeaderDynamic onMenuClick={() => dispatch(toggleSidebar())} />
        <div className='flex flex-1 overflow-hidden pt-20'>
          <Sidebar />
          <div className='flex-1 overflow-auto bg-background p-6'>
            <div className='max-w-4xl mx-auto'>
              <div className='animate-pulse space-y-6'>
                <div className='h-8 bg-muted rounded w-1/3' />
                <div className='h-32 bg-muted rounded' />
                <div className='h-48 bg-muted rounded' />
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (!user) {
    return null
  }

  return (
    <PageTransition>
      <div className='flex flex-col h-screen'>
        <HeaderDynamic onMenuClick={() => dispatch(toggleSidebar())} />
        <div className='flex flex-1 overflow-hidden pt-20'>
          <Sidebar />
          <div className='flex-1 overflow-auto bg-gradient-to-br from-background via-background to-muted/20 p-6 md:h-auto mobile-scroll-container ios-scroll-fix'>
            <div className='max-w-4xl mx-auto space-y-8'>
              {/* Header */}
              <div className='space-y-2'>
                <h1 className='text-3xl font-bold tracking-tight'>{t('settings.title')}</h1>
                <p className='text-muted-foreground'>{t('settings.description')}</p>
              </div>

              {/* Perfil */}
              <Card>
                <CardHeader>
                  <CardTitle className='flex items-center gap-2'>
                    <User className='h-5 w-5' />
                    {t('settings.profile')}
                  </CardTitle>
                  <CardDescription>{t('settings.profileDescription')}</CardDescription>
                </CardHeader>
                <CardContent className='space-y-6'>
                  {/* Avatar y nombre */}
                  <div className='flex flex-col gap-4 sm:flex-row sm:items-start'>
                    <div className='relative self-start'>
                      <Avatar className='h-20 w-20'>
                        <AvatarImage src={user.photoURL || ''} alt={user.displayName || ''} />
                        <AvatarFallback className='text-lg'>
                          {user.displayName
                            ? user.displayName.charAt(0).toUpperCase()
                            : user.email?.charAt(0).toUpperCase() || 'U'}
                        </AvatarFallback>
                      </Avatar>

                      {/* Botón invisible que activa el input file */}
                      <input
                        type='file'
                        accept='image/*'
                        className='hidden'
                        id='avatar-upload'
                        onChange={handleAvatarChange} // Este método ya lo tienes
                      />

                      <label
                        htmlFor='avatar-upload'
                        className='absolute -bottom-2 -right-2 h-8 w-8 rounded-full p-0 bg-white shadow cursor-pointer flex items-center justify-center'
                        aria-label={t('settings.changeAvatar')}
                      >
                        <Camera className='h-4 w-4 text-muted-foreground' />
                      </label>
                    </div>

                    <div className='flex-1 min-w-0 space-y-4'>
                      <div className='space-y-2'>
                        <Label htmlFor='displayName'>{t('settings.username')}</Label>
                        <div className='flex gap-2'>
                          <Input
                            className='min-w-0'
                            id='displayName'
                            value={displayName}
                            onChange={e => handleDisplayNameChange(e.target.value)}
                            disabled={!isEditing}
                            placeholder={t('settings.usernamePlaceholder')}
                          />
                          {!isEditing ? (
                            <Button variant='outline' size='sm' onClick={() => setIsEditing(true)}>
                              <Edit className='h-4 w-4' />
                            </Button>
                          ) : (
                            <Button
                              variant='outline'
                              size='sm'
                              onClick={() => {
                                setIsEditing(false)
                                setDisplayName(originalDisplayName)
                                setHasProfileChanges(false)
                              }}
                            >
                              <X className='h-4 w-4' />
                            </Button>
                          )}
                        </div>
                      </div>

                      <div className='space-y-2'>
                        <Label>{t('auth.email')}</Label>
                        <div className='flex items-center gap-2'>
                          <Input value={user.email || ''} disabled className='bg-muted' />
                          {isGoogleUser && <Badge variant='secondary'>Google</Badge>}
                        </div>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Seguridad */}
              <Card>
                <CardHeader>
                  <CardTitle className='flex items-center gap-2'>
                    <Shield className='h-5 w-5' />
                    {t('settings.security')}
                  </CardTitle>
                  <CardDescription>{t('settings.securityDescription')}</CardDescription>
                </CardHeader>
                <CardContent className='space-y-6'>
                  {!isGoogleUser && (
                    <>
                      <div className='flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
                        <div className='space-y-1'>
                          <Label>{t('settings.changePassword')}</Label>
                          <p className='text-sm text-muted-foreground'>
                            {t('settings.changePasswordDescription')}
                          </p>
                        </div>
                        <Button
                          variant='outline'
                          className='w-full sm:w-auto'
                          onClick={() => setIsPasswordModalOpen(true)}
                        >
                          <Lock className='h-4 w-4 mr-2' />
                          {t('common.change')}
                        </Button>
                      </div>
                      <Separator />
                    </>
                  )}

                  {/* 2FA Setup Component */}
                  {user && (
                    <TwoFactorSetup
                      onComplete={() => {
                        toast({
                          title: t('account.settings.twoFactorUpdated'),
                          description: t('account.settings.twoFactorUpdatedDescription'),
                        })
                      }}
                    />
                  )}

                  {isGoogleUser && (
                    <div className='p-4 bg-blue-50 dark:bg-blue-950/20 rounded-lg border border-blue-200 dark:border-blue-800'>
                      <div className='flex items-center gap-3'>
                        <Shield className='h-5 w-5 text-blue-600' />
                        <div>
                          <p className='font-medium text-blue-900 dark:text-blue-100'>
                            {t('settings.googleLinkedAccount')}
                          </p>
                          <p className='text-sm text-blue-700 dark:text-blue-300'>
                            {t('settings.googlePasswordManaged')}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Notificaciones */}
              <Card>
                <CardHeader>
                  <CardTitle className='flex items-center gap-2'>
                    <Bell className='h-5 w-5' />
                    {t('settings.notifications')}
                  </CardTitle>
                  <CardDescription>{t('settings.notificationsDescription')}</CardDescription>
                </CardHeader>
                <CardContent className='space-y-4'>
                  {/* Notification Item */}
                  <div
                    className='flex items-center justify-between p-4 rounded-lg border border-border/50 hover:bg-muted/50 transition-colors cursor-pointer md:p-3 md:border-0 md:rounded-none md:hover:bg-transparent'
                    onClick={() => handleNotificationChange('email', !emailNotifications)}
                  >
                    <div className='space-y-1 flex-1 mr-4'>
                      <Label className='text-base md:text-sm cursor-pointer'>
                        {t('settings.emailNotifications')}
                      </Label>
                      <p className='text-sm text-muted-foreground'>
                        {t('settings.emailNotificationsDescription')}
                      </p>
                    </div>
                    <div className='flex-shrink-0'>
                      {/* Mobile: Checkbox */}
                      <Checkbox
                        checked={emailNotifications}
                        onCheckedChange={checked =>
                          handleNotificationChange('email', checked === true)
                        }
                        className='h-4 w-4 rounded-md md:hidden'
                      />
                      {/* Desktop: Switch */}
                      <Switch
                        checked={emailNotifications}
                        onCheckedChange={checked =>
                          handleNotificationChange('email', checked === true)
                        }
                        className='hidden md:flex'
                      />
                    </div>
                  </div>

                  <Separator className='md:block hidden' />

                  {/* Notification Item */}
                  <div
                    className='flex items-center justify-between p-4 rounded-lg border border-border/50 hover:bg-muted/50 transition-colors cursor-pointer md:p-3 md:border-0 md:rounded-none md:hover:bg-transparent'
                    onClick={() => handleNotificationChange('push', !pushNotifications)}
                  >
                    <div className='space-y-1 flex-1 mr-4'>
                      <Label className='text-base md:text-sm cursor-pointer'>
                        {t('settings.pushNotifications')}
                      </Label>
                      <p className='text-sm text-muted-foreground'>
                        {t('settings.pushNotificationsDescription')}
                      </p>
                    </div>
                    <div className='flex-shrink-0'>
                      {/* Mobile: Checkbox */}
                      <Checkbox
                        checked={pushNotifications}
                        onCheckedChange={checked =>
                          handleNotificationChange('push', checked === true)
                        }
                        className='h-4 w-4 rounded-md md:hidden'
                      />
                      {/* Desktop: Switch */}
                      <Switch
                        checked={pushNotifications}
                        onCheckedChange={checked =>
                          handleNotificationChange('push', checked === true)
                        }
                        className='hidden md:flex'
                      />
                    </div>
                  </div>

                  <Separator className='md:block hidden' />

                  {/* Notification Item */}
                  <div
                    className='flex items-center justify-between p-4 rounded-lg border border-border/50 hover:bg-muted/50 transition-colors cursor-pointer md:p-3 md:border-0 md:rounded-none md:hover:bg-transparent'
                    onClick={() => handleNotificationChange('marketing', !marketingEmails)}
                  >
                    <div className='space-y-1 flex-1 mr-4'>
                      <Label className='text-base md:text-sm cursor-pointer'>
                        {t('settings.marketingEmails')}
                      </Label>
                      <p className='text-sm text-muted-foreground'>
                        {t('settings.marketingEmailsDescription')}
                      </p>
                    </div>
                    <div className='flex-shrink-0'>
                      {/* Mobile: Checkbox */}
                      <Checkbox
                        checked={marketingEmails}
                        onCheckedChange={checked =>
                          handleNotificationChange('marketing', checked === true)
                        }
                        className='h-4 w-4 rounded-md md:hidden'
                      />
                      {/* Desktop: Switch */}
                      <Switch
                        checked={marketingEmails}
                        onCheckedChange={checked =>
                          handleNotificationChange('marketing', checked === true)
                        }
                        className='hidden md:flex'
                      />
                    </div>
                  </div>

                  <Separator className='md:block hidden' />

                  {/* Notification Item */}
                  <div
                    className='flex items-center justify-between p-4 rounded-lg border border-border/50 hover:bg-muted/50 transition-colors cursor-pointer md:p-3 md:border-0 md:rounded-none md:hover:bg-transparent'
                    onClick={() => handleNotificationChange('newVideos', !newVideosNotifications)}
                  >
                    <div className='space-y-1 flex-1 mr-4'>
                      <Label className='text-base md:text-sm cursor-pointer'>
                        {t('settings.newVideos')}
                      </Label>
                      <p className='text-sm text-muted-foreground'>
                        {t('settings.newVideosDescription')}
                      </p>
                    </div>
                    <div className='flex-shrink-0'>
                      {/* Mobile: Checkbox */}
                      <Checkbox
                        checked={newVideosNotifications}
                        onCheckedChange={checked =>
                          handleNotificationChange('newVideos', checked === true)
                        }
                        className='h-4 w-4 rounded-md md:hidden'
                      />
                      {/* Desktop: Switch */}
                      <Switch
                        checked={newVideosNotifications}
                        onCheckedChange={checked =>
                          handleNotificationChange('newVideos', checked === true)
                        }
                        className='hidden md:flex'
                      />
                    </div>
                  </div>

                  <Separator className='md:block hidden' />

                  {/* Notification Item */}
                  <div
                    className='flex items-center justify-between p-4 rounded-lg border border-border/50 hover:bg-muted/50 transition-colors cursor-pointer md:p-3 md:border-0 md:rounded-none md:hover:bg-transparent'
                    onClick={() => handleNotificationChange('comments', !commentsNotifications)}
                  >
                    <div className='space-y-1 flex-1 mr-4'>
                      <Label className='text-base md:text-sm cursor-pointer'>
                        {t('settings.comments')}
                      </Label>
                      <p className='text-sm text-muted-foreground'>
                        {t('settings.commentsDescription')}
                      </p>
                    </div>
                    <div className='flex-shrink-0'>
                      {/* Mobile: Checkbox */}
                      <Checkbox
                        checked={commentsNotifications}
                        onCheckedChange={checked =>
                          handleNotificationChange('comments', checked === true)
                        }
                        className='h-4 w-4 rounded-md md:hidden'
                      />
                      {/* Desktop: Switch */}
                      <Switch
                        checked={commentsNotifications}
                        onCheckedChange={checked =>
                          handleNotificationChange('comments', checked === true)
                        }
                        className='hidden md:flex'
                      />
                    </div>
                  </div>

                  <Separator className='md:block hidden' />

                  {/* Notification Item */}
                  <div
                    className='flex items-center justify-between p-4 rounded-lg border border-border/50 hover:bg-muted/50 transition-colors cursor-pointer md:p-3 md:border-0 md:rounded-none md:hover:bg-transparent'
                    onClick={() => handleNotificationChange('likes', !likesNotifications)}
                  >
                    <div className='space-y-1 flex-1 mr-4'>
                      <Label className='text-base md:text-sm cursor-pointer'>
                        {t('settings.likes')}
                      </Label>
                      <p className='text-sm text-muted-foreground'>
                        {t('settings.likesDescription')}
                      </p>
                    </div>
                    <div className='flex-shrink-0'>
                      {/* Mobile: Checkbox */}
                      <Checkbox
                        checked={likesNotifications}
                        onCheckedChange={checked =>
                          handleNotificationChange('likes', checked === true)
                        }
                        className='h-4 w-4 rounded-md md:hidden'
                      />
                      {/* Desktop: Switch */}
                      <Switch
                        checked={likesNotifications}
                        onCheckedChange={checked =>
                          handleNotificationChange('likes', checked === true)
                        }
                        className='hidden md:flex'
                      />
                    </div>
                  </div>

                  <Separator className='md:block hidden' />

                  {/* Notification Item */}
                  <div
                    className='flex items-center justify-between p-4 rounded-lg border border-border/50 hover:bg-muted/50 transition-colors cursor-pointer md:p-3 md:border-0 md:rounded-none md:hover:bg-transparent'
                    onClick={() => handleNotificationChange('followers', !followersNotifications)}
                  >
                    <div className='space-y-1 flex-1 mr-4'>
                      <Label className='text-base md:text-sm cursor-pointer'>
                        {t('settings.newFollowers')}
                      </Label>
                      <p className='text-sm text-muted-foreground'>
                        {t('settings.newFollowersDescription')}
                      </p>
                    </div>
                    <div className='flex-shrink-0'>
                      {/* Mobile: Checkbox */}
                      <Checkbox
                        checked={followersNotifications}
                        onCheckedChange={checked =>
                          handleNotificationChange('followers', checked === true)
                        }
                        className='h-4 w-4 rounded-md md:hidden'
                      />
                      {/* Desktop: Switch */}
                      <Switch
                        checked={followersNotifications}
                        onCheckedChange={checked =>
                          handleNotificationChange('followers', checked === true)
                        }
                        className='hidden md:flex'
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Idioma */}
              <Card>
                <CardHeader>
                  <CardTitle className='flex items-center gap-2'>
                    <Globe className='h-5 w-5' />
                    {t('account.settings.languageTitle')}
                  </CardTitle>
                  <CardDescription>{t('account.settings.languageDescription')}</CardDescription>
                </CardHeader>
                <CardContent>
                  <div
                    role='radiogroup'
                    aria-label={t('language.changeLanguage')}
                    className='flex flex-wrap gap-2'
                  >
                    {LOCALES.map(code => {
                      const active = i18n.language.startsWith(code)
                      return (
                        <Button
                          key={code}
                          role='radio'
                          aria-checked={active}
                          variant={active ? 'default' : 'outline'}
                          lang={code}
                          onClick={() => void setLocale(i18n, code)}
                        >
                          {LANGUAGE_NAMES[code]}
                        </Button>
                      )
                    })}
                  </div>
                </CardContent>
              </Card>

              {/* Zona de peligro */}
              <Card className='border-destructive/50 bg-destructive/5'>
                <CardHeader>
                  <CardTitle className='flex items-center gap-2 text-destructive'>
                    <Trash2 className='h-5 w-5' />
                    {t('settings.dangerZone')}
                  </CardTitle>
                  <CardDescription>{t('settings.dangerZoneDescription')}</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className='flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between p-4 border border-destructive/20 rounded-lg'>
                    <div className='space-y-1'>
                      <Label className='text-destructive'>{t('settings.deleteAccount')}</Label>
                      <p className='text-sm text-muted-foreground'>
                        {t('settings.deleteAccountDescription')}
                      </p>
                    </div>
                    <DeleteAccountDialog user={user} />
                  </div>
                </CardContent>
              </Card>

              {/* Botón de guardar fijo */}
              <div className='sticky bottom-0 bg-background/80 backdrop-blur-sm border-t p-4 -mx-6 md:p-4'>
                <div className='max-w-4xl mx-auto flex flex-col-reverse md:flex-row justify-end gap-3 md:gap-2'>
                  {hasAnyChanges && (
                    <Button
                      variant='outline'
                      onClick={handleCancelChanges}
                      disabled={saving}
                      className='w-full md:w-auto h-12 md:h-10 text-base md:text-sm'
                    >
                      {t('settings.cancelChanges')}
                    </Button>
                  )}
                  <Button
                    onClick={handleSaveAll}
                    disabled={!hasAnyChanges || saving}
                    className='w-full md:w-auto min-w-[140px] h-12 md:h-10 text-base md:text-sm'
                  >
                    <Save className='h-5 w-5 mr-2 md:h-4 md:w-4' />
                    {saving ? t('settings.saving') : t('settings.saveChanges')}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Password Change Modal */}
        <PasswordChangeModal
          isOpen={isPasswordModalOpen}
          onClose={() => setIsPasswordModalOpen(false)}
          onPasswordChange={handlePasswordChange}
          loading={passwordChangeLoading}
        />
      </div>
    </PageTransition>
  )
}
