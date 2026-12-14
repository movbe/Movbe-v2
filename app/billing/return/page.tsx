'use client'

import { CheckCircle2, Clock, Loader2, XCircle } from 'lucide-react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Suspense, useEffect, useState } from 'react'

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
      title: 'Confirmando tu pago…',
      text: 'Esto toma solo unos segundos.',
    },
    active: {
      icon: <CheckCircle2 className='h-10 w-10 text-emerald-500' />,
      title: '¡Tu plan está activo!',
      text: 'Ya puedes usar todas las funciones de tu nuevo plan.',
    },
    pending: {
      icon: <Clock className='h-10 w-10 text-amber-500' />,
      title: 'Tu pago está en proceso',
      text: 'Mercado Pago aún no lo confirma. Tu plan se activa automáticamente apenas se apruebe.',
    },
    failed: {
      icon: <XCircle className='h-10 w-10 text-destructive' />,
      title: 'El pago no se completó',
      text: 'No se realizó ningún cobro. Puedes intentarlo de nuevo.',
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
        <CardContent className='flex justify-center gap-2'>
          {state === 'failed' ? (
            <Button asChild>
              <Link href='/pricing'>Ver planes</Link>
            </Button>
          ) : (
            <>
              <Button asChild>
                <Link href='/share'>Compartir un video</Link>
              </Button>
              <Button asChild variant='outline'>
                <Link href='/billing'>Ir a Facturación</Link>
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
