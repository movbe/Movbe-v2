'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { authErrorMessage, sendPasswordReset } from '@/lib/auth/session'

export default function RecoveryPage() {
  const { t } = useTranslation()
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const router = useRouter()

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setIsLoading(true)
    setError('')

    const formData = new FormData(event.currentTarget)
    const email = formData.get('email') as string

    try {
      await sendPasswordReset(email)
      setSuccess(true)
    } catch (error) {
      setError(authErrorMessage(error))
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className='min-h-screen flex items-center justify-center bg-muted/50 p-4 overflow-y-auto mobile-scroll-container ios-scroll-fix'>
      <Card className='w-full max-w-md'>
        <CardHeader className='space-y-1'>
          <CardTitle className='text-2xl text-center'>{t('auth.recoverPassword')}</CardTitle>
          <CardDescription className='text-center'>
            {t('auth.recoverPasswordDescription')}
          </CardDescription>
        </CardHeader>
        {success ? (
          <CardContent className='space-y-4'>
            <Alert>
              <AlertDescription>{t('auth.passwordResetEmailSent')}</AlertDescription>
            </Alert>
            <Button className='w-full' variant='outline' onClick={() => router.push('/auth/login')}>
              {t('auth.backToLogin')}
            </Button>
          </CardContent>
        ) : (
          <form onSubmit={onSubmit}>
            <CardContent className='space-y-4'>
              {error && (
                <Alert variant='destructive'>
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
              <div className='space-y-2'>
                <Label htmlFor='email'>{t('auth.email')}</Label>
                <Input
                  id='email'
                  name='email'
                  type='email'
                  placeholder={t('auth.emailPlaceholder')}
                  required
                  disabled={isLoading}
                />
              </div>
              <Button className='w-full' disabled={isLoading}>
                {isLoading ? t('auth.sendingInstructions') : t('auth.sendInstructions')}
              </Button>
            </CardContent>
          </form>
        )}
        <CardFooter className='flex flex-col items-center'>
          <p className='text-sm text-muted-foreground text-center'>
            {t('auth.rememberedPassword')}{' '}
            <Link href='/auth/login' className='text-primary hover:underline'>
              {t('auth.signIn')}
            </Link>
          </p>
        </CardFooter>
      </Card>
    </div>
  )
}
