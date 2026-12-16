'use client'

import { AlertCircle, Check, Shield, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  authErrorMessage,
  hasSecondFactor,
  removeSecondFactor,
  startEnrollment,
  verifyCode,
  type Enrollment,
} from '@/lib/auth/session'
import { useAnalytics } from '@/lib/hooks/useAnalytics'

/** Turns two-step verification with an authenticator app on and off. */
export default function TwoFactorSetup({ onComplete }: { onComplete?: () => void }) {
  const { t } = useTranslation()
  const [enabled, setEnabled] = useState<boolean | null>(null)
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null)
  const [code, setCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const { trackAuth } = useAnalytics()

  useEffect(() => {
    hasSecondFactor()
      .then(setEnabled)
      .catch(err => setError(authErrorMessage(err)))
  }, [])

  const run = async (action: () => Promise<void>) => {
    setLoading(true)
    setError('')
    try {
      await action()
    } catch (err) {
      setError(authErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  const start = () =>
    run(async () => {
      setCode('')
      setEnrollment(await startEnrollment())
    })

  const finish = (event: React.FormEvent) => {
    event.preventDefault()
    if (!enrollment) return
    run(async () => {
      await verifyCode(code, enrollment.factorId)
      setEnrollment(null)
      setEnabled(true)
      trackAuth('2fa_setup_complete', 'totp')
      onComplete?.()
    })
  }

  const disable = () => {
    if (!window.confirm(t('authPages.twoFactor.confirmDisable'))) return
    run(async () => {
      await removeSecondFactor()
      setEnabled(false)
      trackAuth('2fa_disabled', 'user_action')
      onComplete?.()
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className='flex items-center gap-2'>
          <Shield className='h-5 w-5' />
          {t('authPages.twoFactor.title')}
        </CardTitle>
        <CardDescription>{t('authPages.twoFactor.setupDescription')}</CardDescription>
      </CardHeader>
      <CardContent className='space-y-4'>
        {error && (
          <Alert variant='destructive'>
            <AlertCircle className='h-4 w-4' />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {enrollment ? (
          <form onSubmit={finish} className='space-y-4'>
            <p className='text-sm text-muted-foreground'>{t('authPages.twoFactor.scanStep')}</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={enrollment.qrCode}
              alt={t('authPages.twoFactor.qrAlt')}
              className='h-44 w-44 rounded-lg bg-white p-2'
            />
            <p className='text-xs text-muted-foreground'>
              {t('authPages.twoFactor.cantScan')}{' '}
              <code className='break-all font-mono'>{enrollment.secret}</code>
            </p>
            <div className='space-y-2'>
              <Label htmlFor='totp-code'>{t('authPages.twoFactor.codeStep')}</Label>
              <Input
                id='totp-code'
                inputMode='numeric'
                autoComplete='one-time-code'
                placeholder='123456'
                value={code}
                onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                disabled={loading}
                className='max-w-40 tracking-widest'
              />
            </div>
            <div className='flex flex-wrap gap-2'>
              <Button type='submit' disabled={loading || code.length < 6}>
                {loading ? t('auth.verifying') : t('authPages.twoFactor.activate')}
              </Button>
              <Button
                type='button'
                variant='outline'
                disabled={loading}
                onClick={() => setEnrollment(null)}
              >
                {t('common.cancel')}
              </Button>
            </div>
          </form>
        ) : enabled ? (
          <div className='flex items-center justify-between gap-2'>
            <Badge variant='default' className='bg-green-100 text-green-800'>
              <Check className='h-3 w-3 mr-1' />
              {t('authPages.twoFactor.on')}
            </Badge>
            <Button variant='outline' size='sm' onClick={disable} disabled={loading}>
              {t('authPages.twoFactor.deactivate')}
            </Button>
          </div>
        ) : (
          <div className='flex items-center justify-between gap-2'>
            <Badge variant='secondary'>
              <X className='h-3 w-3 mr-1' />
              {t('authPages.twoFactor.off')}
            </Badge>
            <Button size='sm' onClick={start} disabled={loading || enabled === null}>
              {t('authPages.twoFactor.activate')}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
