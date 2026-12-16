'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import TwoFactorVerification from '@/components/TwoFactorVerification'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { authErrorMessage, setNewPassword, signOut } from '@/lib/auth/session'
import { useToast } from '@/lib/hooks/use-toast'
import { useAppSelector } from '@/lib/store/hooks'
import { Validator } from '@/lib/utils/validation'

/** Opened from the password recovery email, which signs the user in with a one-time link. */
export default function ResetPasswordPage() {
  const { t } = useTranslation()
  const { user, needsSecondFactor, loading } = useAppSelector(state => state.auth)
  const { toast } = useToast()
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const problem = Validator.passwordStrength(password)
    if (problem) {
      setError(problem)
      return
    }
    setSaving(true)
    setError('')
    try {
      await setNewPassword(password)
      toast({ title: t('authPages.reset.passwordUpdated') })
      router.push('/')
    } catch (err) {
      setError(authErrorMessage(err))
      setSaving(false)
    }
  }

  return (
    <div className='min-h-screen flex items-center justify-center bg-muted/50 p-4'>
      {needsSecondFactor ? (
        <TwoFactorVerification
          onSuccess={() => {}}
          onCancel={() => {
            signOut().finally(() => router.push('/auth/login'))
          }}
        />
      ) : (
        <Card className='w-full max-w-md'>
          <CardHeader className='space-y-1'>
            <CardTitle className='text-2xl text-center'>{t('authPages.reset.title')}</CardTitle>
            <CardDescription className='text-center'>
              {loading || user
                ? t('authPages.reset.description')
                : t('authPages.reset.linkExpired')}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!loading && !user ? (
              <Button className='w-full' asChild>
                <Link href='/auth/recovery'>{t('authPages.reset.requestNewLink')}</Link>
              </Button>
            ) : (
              <form onSubmit={submit} className='space-y-4'>
                {error && (
                  <Alert variant='destructive'>
                    <AlertDescription>{error}</AlertDescription>
                  </Alert>
                )}
                <div className='space-y-2'>
                  <Label htmlFor='new-password'>{t('authPages.reset.newPassword')}</Label>
                  <Input
                    id='new-password'
                    type='password'
                    autoComplete='new-password'
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    disabled={saving || !user}
                    required
                  />
                </div>
                <Button className='w-full' disabled={saving || !user || !password}>
                  {saving ? t('settings.saving') : t('authPages.reset.savePassword')}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
