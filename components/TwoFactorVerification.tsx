'use client'

import { AlertCircle, Shield } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { authErrorMessage, verifyCode } from '@/lib/auth/session'
import { useAnalytics } from '@/lib/hooks/useAnalytics'

interface Props {
  onSuccess: () => void
  onCancel: () => void
}

/** Second step of a sign-in: the 6-digit code from the user's authenticator app. */
export default function TwoFactorVerification({ onSuccess, onCancel }: Props) {
  const { t } = useTranslation()
  const [code, setCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const { trackAuth } = useAnalytics()

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setLoading(true)
    setError('')
    try {
      await verifyCode(code)
      trackAuth('2fa_verification_success', 'login')
      onSuccess()
    } catch (err) {
      setError(authErrorMessage(err))
      setCode('')
      setLoading(false)
    }
  }

  return (
    <Card className='w-full max-w-md mx-auto'>
      <CardHeader className='text-center'>
        <CardTitle className='flex items-center justify-center gap-2'>
          <Shield className='h-5 w-5' />
          {t('authPages.twoFactor.title')}
        </CardTitle>
        <CardDescription>{t('authPages.twoFactor.verifyDescription')}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className='space-y-4'>
          {error && (
            <Alert variant='destructive'>
              <AlertCircle className='h-4 w-4' />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <div className='space-y-2'>
            <Label htmlFor='verification-code'>{t('authPages.twoFactor.codeLabel')}</Label>
            <Input
              id='verification-code'
              inputMode='numeric'
              autoComplete='one-time-code'
              autoFocus
              placeholder='123456'
              value={code}
              onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              disabled={loading}
              className='text-center text-lg tracking-widest'
            />
          </div>
          <Button type='submit' disabled={loading || code.length < 6} className='w-full'>
            {loading ? t('auth.verifying') : t('authPages.twoFactor.verify')}
          </Button>
          <Button
            type='button'
            variant='ghost'
            onClick={onCancel}
            disabled={loading}
            className='w-full'
          >
            {t('common.cancel')}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
