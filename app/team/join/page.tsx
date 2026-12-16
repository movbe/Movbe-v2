'use client'

import { Loader2, Users } from 'lucide-react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Suspense, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { PageShell } from '@/components/billing/PageShell'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useAuth } from '@/contexts/AuthContext'
import { authFetch } from '@/lib/auth/authFetch'

function JoinInner() {
  const token = useSearchParams().get('token') || ''
  const { user, loading } = useAuth()
  const router = useRouter()
  const { t } = useTranslation()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const join = async () => {
    setBusy(true)
    setError(null)
    try {
      const res = await authFetch('/api/v1/team/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || t('billing.join.failed'))
      router.push('/billing')
    } catch (err) {
      setError(err instanceof Error ? err.message : t('billing.join.failed'))
      setBusy(false)
    }
  }

  return (
    <PageShell>
      <Card className='text-center'>
        <CardHeader className='items-center space-y-3'>
          <Users className='h-10 w-10 text-primary' />
          <CardTitle>{t('billing.join.title')}</CardTitle>
          <CardDescription>{t('billing.join.description')}</CardDescription>
        </CardHeader>
        <CardContent className='space-y-3'>
          {!token ? (
            <p className='text-sm text-destructive'>{t('billing.join.incompleteLink')}</p>
          ) : loading ? (
            <Loader2 className='mx-auto h-5 w-5 animate-spin text-muted-foreground' />
          ) : !user ? (
            <div className='space-y-2'>
              <p className='text-sm text-muted-foreground'>{t('billing.join.signInFirst')}</p>
              <div className='flex flex-wrap justify-center gap-2'>
                <Button asChild>
                  <Link href='/auth/login'>{t('billing.page.signIn')}</Link>
                </Button>
                <Button asChild variant='outline'>
                  <Link href='/auth/register'>{t('billing.join.createAccount')}</Link>
                </Button>
              </div>
            </div>
          ) : (
            <Button onClick={join} disabled={busy} className='gap-2'>
              {busy && <Loader2 className='h-4 w-4 animate-spin' />}
              {t('billing.join.joinTeam')}
            </Button>
          )}
          {error && <p className='text-sm text-destructive'>{error}</p>}
        </CardContent>
      </Card>
    </PageShell>
  )
}

export default function TeamJoinPage() {
  return (
    <Suspense fallback={null}>
      <JoinInner />
    </Suspense>
  )
}
