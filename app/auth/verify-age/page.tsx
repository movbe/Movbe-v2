'use client'

import { CalendarIcon, Shield, UserCheck } from 'lucide-react'
import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/lib/hooks/use-toast'
import { useNavigation } from '@/lib/hooks/useNavigation'
import { updateMyAccount } from '@/lib/services/AccountService'
import { useAppDispatch, useAppSelector } from '@/lib/store/hooks'
import { setUserProfile } from '@/lib/store/slices/authSlice'

export default function VerifyAgePage() {
  const { t } = useTranslation()
  // Read from the same store the route guard uses, or the two disagree and bounce the user home
  const { userProfile, user, loading } = useAppSelector(state => state.auth)
  const dispatch = useAppDispatch()
  const { navigateTo } = useNavigation()
  const { toast } = useToast()
  const [birthDate, setBirthDate] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [acceptedTerms, setAcceptedTerms] = useState(false)

  // Redirect if user is already verified or not logged in
  useEffect(() => {
    if (!loading) {
      if (!user) {
        navigateTo('/auth/login')
        return
      }

      if (userProfile?.ageVerified) {
        navigateTo('/')
        return
      }
    }
  }, [user, userProfile, loading, navigateTo])

  const calculateAge = (birthDate: string): number => {
    const today = new Date()
    const birth = new Date(birthDate)
    let age = today.getFullYear() - birth.getFullYear()
    const monthDiff = today.getMonth() - birth.getMonth()

    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
      age--
    }

    return age
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!user || !userProfile) {
      toast({
        title: t('auth.authError'),
        description: t('auth.pleaseSignInAgain'),
        variant: 'destructive',
      })
      return
    }

    if (!birthDate) {
      toast({
        title: t('auth.dateRequired'),
        description: t('auth.enterBirthDate'),
        variant: 'destructive',
      })
      return
    }

    if (!acceptedTerms) {
      toast({
        title: t('auth.termsRequired'),
        description: t('auth.mustAcceptTerms'),
        variant: 'destructive',
      })
      return
    }

    const age = calculateAge(birthDate)

    if (age < 18) {
      toast({
        title: t('auth.insufficientAge'),
        description: t('auth.mustBe18Plus'),
        variant: 'destructive',
      })
      return
    }

    setIsSubmitting(true)

    try {
      const { profile } = await updateMyAccount({ dateOfBirth: birthDate, acceptTerms: true })
      dispatch(setUserProfile(profile))

      toast({
        title: t('auth.verificationComplete'),
        description: t('auth.ageVerifiedSuccess'),
      })

      // Redirect to home page
      navigateTo('/')
    } catch {
      // Error updating user profile
      toast({
        title: t('common.error'),
        description: t('auth.ageVerificationError'),
        variant: 'destructive',
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  const maxDate = new Date()
  maxDate.setFullYear(maxDate.getFullYear() - 13) // Minimum 13 years old to even select

  if (loading) {
    return (
      <div className='min-h-screen flex items-center justify-center bg-gradient-to-br from-background via-background to-muted/30'>
        <div className='text-center'>
          <div className='animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto'></div>
          <p className='mt-2 text-muted-foreground'>{t('auth.verifyingAuth')}</p>
        </div>
      </div>
    )
  }

  return (
    <div className='min-h-screen flex items-center justify-center bg-gradient-to-br from-background via-background to-muted/30 p-4 overflow-y-auto mobile-scroll-container ios-scroll-fix'>
      <Card className='w-full max-w-md'>
        <CardHeader className='text-center'>
          <div className='mx-auto w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mb-4'>
            <Shield className='h-8 w-8 text-primary' />
          </div>
          <CardTitle className='text-2xl font-bold'>{t('auth.ageVerification')}</CardTitle>
          <CardDescription className='text-center'>
            {t('auth.ageVerificationDescription')}
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit} className='space-y-6'>
            <div className='space-y-2'>
              <Label htmlFor='birthDate' className='flex items-center gap-2'>
                <CalendarIcon className='h-4 w-4' />
                {t('auth.birthDate')}
              </Label>
              <Input
                id='birthDate'
                type='date'
                value={birthDate}
                onChange={e => setBirthDate(e.target.value)}
                max={maxDate.toISOString().split('T')[0]}
                required
                className='w-full'
              />
              {birthDate && (
                <p className='text-sm text-muted-foreground'>
                  {t('auth.calculatedAge', { age: calculateAge(birthDate) })}
                </p>
              )}
            </div>

            <div className='space-y-4'>
              <div className='flex items-start space-x-2'>
                <input
                  type='checkbox'
                  id='terms'
                  checked={acceptedTerms}
                  onChange={e => setAcceptedTerms(e.target.checked)}
                  className='mt-1'
                  required
                />
                <label htmlFor='terms' className='text-sm text-muted-foreground leading-relaxed'>
                  {t('auth.acceptTerms')}{' '}
                  <a href='/terms' target='_blank' className='text-primary hover:underline'>
                    {t('auth.termsAndConditions')}
                  </a>{' '}
                  {t('auth.confirmAdult')}
                </label>
              </div>
            </div>

            <Button
              type='submit'
              className='w-full flex items-center gap-2'
              disabled={isSubmitting || !birthDate || !acceptedTerms}
            >
              {isSubmitting ? (
                <>
                  <div className='animate-spin rounded-full h-4 w-4 border-b-2 border-white'></div>
                  {t('auth.verifying')}
                </>
              ) : (
                <>
                  <UserCheck className='h-4 w-4' />
                  {t('auth.verifyAge')}
                </>
              )}
            </Button>
          </form>

          <div className='mt-6 p-4 bg-muted/30 rounded-lg'>
            <div className='flex items-start gap-3'>
              <Shield className='h-5 w-5 text-primary mt-0.5 flex-shrink-0' />
              <div className='space-y-1'>
                <p className='text-sm font-medium'>{t('auth.whyVerifyAge')}</p>
                <p className='text-xs text-muted-foreground'>
                  {t('auth.ageVerificationExplanation')}
                </p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
