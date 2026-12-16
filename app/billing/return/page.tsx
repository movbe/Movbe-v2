'use client'

import { CheckCircle2, Clock, Loader2, XCircle } from 'lucide-react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Suspense, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { PageShell } from '@/components/billing/PageShell'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useAuth } from '@/contexts/AuthContext'
import { authFetch } from '@/lib/auth/authFetch'

type State = 'checking' | 'active' | 'pending' | 'failed'

/** Mercado Pago sends the buyer back here with ?preapproval_id=… after the checkout. */
function ReturnInner() {
  const params = useSearchParams()
  const { user, loading } = useAuth()
  const { t } = useTranslation()
  const [state, setState] = useState<State>('checking')
  const preapprovalId = params.get('preapproval_id')

  useEffect(() => {
    if (loading || !user) return
    if (!preapprovalId) {
      setState('pending')
      return
    }
    let cancelled = false
    let attempts = 0
    const check = async () => {
      attempts++
      const res = await authFetch('/api/v1/billing/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preapprovalId }),
      }).catch(() => null)
      const data = res?.ok ? await res.json() : null
      if (cancelled) return
      if (data?.active) return setState('active')
      if (data?.status === 'cancelled') return setState('failed')
      // The payment can take a few seconds to be confirmed
      if (attempts < 6) setTimeout(check, 3000)
      else setState('pending')
    }
    check()
    return () => {
      cancelled = true
    }
  }, [loading, user, preapprovalId])

  const view = {
    checking: {
      icon: <Loader2 className='h-10 w-10 animate-spin text-muted-foreground' />,
      title: t('billing.return.checkingTitle'),
      text: t('billing.return.checkingText'),
    },
    active: {
      icon: <CheckCircle2 className='h-10 w-10 text-emerald-500' />,
      title: t('billing.return.activeTitle'),
      text: t('billing.return.activeText'),
    },
    pending: {
      icon: <Clock className='h-10 w-10 text-amber-500' />,
      title: t('billing.return.pendingTitle'),
      text: t('billing.return.pendingText'),
    },
    failed: {
      icon: <XCircle className='h-10 w-10 text-destructive' />,
      title: t('billing.return.failedTitle'),
      text: t('billing.return.failedText'),
    },
  }[state]

  return (
    <PageShell>
      <Card className='text-center'>
        <CardHeader className='items-center space-y-3'>
          {view.icon}
          <CardTitle>{view.title}</CardTitle>
          <CardDescription>{view.text}</CardDescription>
        </CardHeader>
        <CardContent className='flex flex-wrap justify-center gap-2'>
          {state === 'failed' ? (
            <Button asChild>
              <Link href='/pricing'>{t('billing.page.viewPlans')}</Link>
            </Button>
          ) : (
            <>
              <Button asChild>
                <Link href='/share'>{t('billing.return.shareVideo')}</Link>
              </Button>
              <Button asChild variant='outline'>
                <Link href='/billing'>{t('billing.return.goToBilling')}</Link>
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </PageShell>
  )
}

export default function BillingReturnPage() {
  return (
    <Suspense fallback={null}>
      <ReturnInner />
    </Suspense>
  )
}
