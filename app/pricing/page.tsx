'use client'

import { Check, Loader2, Minus, Plus } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

import { formatMoney, PageShell } from '@/components/billing/PageShell'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/contexts/AuthContext'
import { authFetch } from '@/lib/auth/authFetch'
import { useToast } from '@/lib/hooks/use-toast'
import { monthlyUsd, type PaidPlanTier } from '@/lib/billing/plans'

interface PricingPlan {
  tier: PaidPlanTier
  name: string
  usdPerMonth: number
  perSeat: boolean
  highlights: string[]
  chargePerUnit: number
}

interface Pricing {
  currency: string
  paymentsEnabled: boolean
  plans: PricingPlan[]
}

interface Overview {
  plan: { planTier: string }
  subscription: { status: string; planTier: PaidPlanTier; seats: number } | null
}

const FREE_HIGHLIGHTS = [
  '3 videos con voz al mes',
  'Notas de voz de hasta 5 s',
  'Marca Movbe visible',
]
const ENTERPRISE_HIGHLIGHTS = [
  'Todo lo de Business',
  'Previews privados que expiran',
  'Notas de voz de hasta 30 s',
  'Soporte y acuerdos a medida',
]

export default function PricingPage() {
  const { user, loading: authLoading } = useAuth()
  const router = useRouter()
  const { toast } = useToast()
  const [pricing, setPricing] = useState<Pricing | null>(null)
  const [overview, setOverview] = useState<Overview | null>(null)
  const [seats, setSeats] = useState(3)
  const [busy, setBusy] = useState<PaidPlanTier | null>(null)
  const [payerEmail, setPayerEmail] = useState('')

  useEffect(() => {
    if (user?.email) setPayerEmail(user.email)
  }, [user?.email])

  useEffect(() => {
    fetch('/api/v1/billing/pricing')
      .then(r => (r.ok ? r.json() : null))
      .then(setPricing)
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (authLoading || !user) return
    authFetch('/api/v1/billing')
      .then(r => (r.ok ? r.json() : null))
      .then((data: Overview | null) => {
        setOverview(data)
        // Start from the seats they have, or the number picked on the billing page
        const picked = Number(new URLSearchParams(window.location.search).get('seats'))
        const own = data?.subscription?.planTier === 'business' ? data.subscription.seats : null
        if (Number.isInteger(picked) && picked >= 1 && picked <= 500) setSeats(picked)
        else if (own) setSeats(own)
      })
      .catch(() => {})
  }, [authLoading, user])

  const active = overview?.subscription?.status === 'authorized' ? overview.subscription : null

  // Costs more than the current plan: paid now through a new checkout
  const isUpgrade = (tier: PaidPlanTier) =>
    active !== null && monthlyUsd(tier, seats) > monthlyUsd(active.planTier, active.seats)

  const choose = async (tier: PaidPlanTier) => {
    if (!user) {
      router.push('/auth/login')
      return
    }
    if (
      isUpgrade(tier) &&
      !window.confirm(
        'Pagas hoy el valor completo del nuevo plan y tu suscripción anterior se cancela cuando se confirme el pago. ¿Continuar?'
      )
    ) {
      return
    }
    setBusy(tier)
    try {
      const planSeats = tier === 'business' ? seats : 1
      if (active) {
        const res = await authFetch('/api/v1/billing/change', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ plan: tier, seats: planSeats, payerEmail }),
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'No se pudo cambiar el plan.')
        if (data.checkoutUrl) {
          window.location.assign(data.checkoutUrl)
          return
        }
        toast({
          title: 'Cambio guardado',
          description: 'Aplica con tu próximo pago. Hasta entonces conservas tu plan actual.',
        })
        router.push('/billing')
        return
      }
      const res = await authFetch('/api/v1/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: tier, seats: planSeats, payerEmail }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'No se pudo iniciar el pago.')
      window.location.assign(data.checkoutUrl)
    } catch (err) {
      toast({
        title: 'Error',
        description: err instanceof Error ? err.message : 'Intenta de nuevo.',
        variant: 'destructive',
      })
      setBusy(null)
    }
  }

  const currentTier = overview?.plan.planTier ?? (user ? null : null)

  const actionLabel = (tier: PaidPlanTier) => {
    if (active?.planTier === tier && (tier !== 'business' || active.seats === seats))
      return 'Tu plan actual'
    if (active)
      return tier === 'business' && active.planTier === 'business'
        ? 'Actualizar asientos'
        : 'Cambiar a este plan'
    return 'Suscribirme'
  }

  return (
    <PageShell wide>
      <div className='text-center space-y-2'>
        <h1 className='text-3xl md:text-4xl font-bold'>Planes de Movbe</h1>
        <p className='text-muted-foreground'>
          Comparte videos con tu voz. Empieza gratis y mejora cuando lo necesites.
        </p>
        {pricing && pricing.currency !== 'USD' && (
          <p className='text-xs text-muted-foreground'>
            Precios en USD. Mercado Pago cobra el equivalente en {pricing.currency} cada mes.
          </p>
        )}
      </div>

      {user && pricing?.paymentsEnabled && (
        <div className='mx-auto max-w-sm space-y-1.5'>
          <Label htmlFor='payer-email'>Correo de tu cuenta de Mercado Pago</Label>
          <Input
            id='payer-email'
            type='email'
            value={payerEmail}
            onChange={e => setPayerEmail(e.target.value)}
          />
          <p className='text-xs text-muted-foreground'>
            Debe ser el mismo con el que vas a pagar; si no coincide, Mercado Pago rechaza el pago.
          </p>
        </div>
      )}

      <div className='grid gap-4 md:grid-cols-2 xl:grid-cols-5'>
        <PlanCard
          name='Free'
          price='USD 0'
          highlights={FREE_HIGHLIGHTS}
          current={currentTier === 'free'}
          action={
            <Button variant='outline' className='w-full' asChild>
              <Link href='/share'>{user ? 'Empezar a compartir' : 'Crear cuenta gratis'}</Link>
            </Button>
          }
        />

        {(pricing?.plans ?? []).map(p => {
          const units = p.perSeat ? seats : 1
          const label = actionLabel(p.tier)
          return (
            <PlanCard
              key={p.tier}
              name={p.name}
              price={`USD ${p.usdPerMonth * units}`}
              priceNote={p.perSeat ? `USD ${p.usdPerMonth} por asiento` : undefined}
              charge={
                pricing && pricing.currency !== 'USD'
                  ? `≈ ${formatMoney(p.chargePerUnit * units, pricing.currency)}/mes`
                  : undefined
              }
              highlights={p.highlights}
              featured={p.tier === 'pro'}
              current={currentTier === p.tier}
              extra={
                p.perSeat ? (
                  <div className='flex items-center justify-between rounded-lg border px-3 py-2'>
                    <span className='text-sm'>Asientos</span>
                    <div className='flex items-center gap-2'>
                      <Button
                        type='button'
                        size='icon'
                        variant='ghost'
                        className='h-7 w-7'
                        onClick={() => setSeats(s => Math.max(1, s - 1))}
                        aria-label='Quitar asiento'
                      >
                        <Minus className='h-3.5 w-3.5' />
                      </Button>
                      <span className='w-6 text-center tabular-nums'>{seats}</span>
                      <Button
                        type='button'
                        size='icon'
                        variant='ghost'
                        className='h-7 w-7'
                        onClick={() => setSeats(s => Math.min(500, s + 1))}
                        aria-label='Agregar asiento'
                      >
                        <Plus className='h-3.5 w-3.5' />
                      </Button>
                    </div>
                  </div>
                ) : null
              }
              action={
                <Button
                  className='w-full gap-2'
                  variant={p.tier === 'pro' ? 'default' : 'outline'}
                  disabled={
                    !pricing?.paymentsEnabled || busy !== null || label === 'Tu plan actual'
                  }
                  onClick={() => choose(p.tier)}
                >
                  {busy === p.tier && <Loader2 className='h-4 w-4 animate-spin' />}
                  <span>{pricing?.paymentsEnabled ? label : 'Próximamente'}</span>
                </Button>
              }
            />
          )
        })}

        <PlanCard
          name='Enterprise'
          price='A medida'
          highlights={ENTERPRISE_HIGHLIGHTS}
          current={currentTier === 'enterprise'}
          action={
            <Button variant='outline' className='w-full' asChild>
              <Link href='/contact'>Hablar con ventas</Link>
            </Button>
          }
        />
      </div>

      <p className='text-center text-xs text-muted-foreground'>
        Pagos procesados por Mercado Pago. Cancela cuando quieras desde{' '}
        <Link href='/billing' className='underline'>
          Facturación
        </Link>
        ; conservas tu plan hasta el final del periodo pagado.
      </p>
    </PageShell>
  )
}

function PlanCard(props: {
  name: string
  price: string
  priceNote?: string
  charge?: string
  highlights: string[]
  featured?: boolean
  current?: boolean
  extra?: React.ReactNode
  action: React.ReactNode
}) {
  return (
    <Card className={`flex flex-col ${props.featured ? 'border-primary shadow-md' : ''}`}>
      <CardHeader className='space-y-1'>
        <div className='flex items-center justify-between gap-2'>
          <CardTitle className='text-lg'>{props.name}</CardTitle>
          {props.current ? (
            <Badge variant='secondary'>Actual</Badge>
          ) : props.featured ? (
            <Badge>Recomendado</Badge>
          ) : null}
        </div>
        <CardDescription className='space-y-0.5'>
          <span className='block text-2xl font-bold text-foreground'>
            {props.price}
            {props.price.startsWith('USD') && props.price !== 'USD 0' && (
              <span className='text-sm font-normal text-muted-foreground'>/mes</span>
            )}
          </span>
          {props.priceNote && <span className='block text-xs'>{props.priceNote}</span>}
          {props.charge && <span className='block text-xs'>{props.charge}</span>}
        </CardDescription>
      </CardHeader>
      <CardContent className='flex flex-1 flex-col gap-4'>
        <ul className='space-y-2 text-sm flex-1'>
          {props.highlights.map(h => (
            <li key={h} className='flex gap-2'>
              <Check className='h-4 w-4 text-primary shrink-0 mt-0.5' />
              <span>{h}</span>
            </li>
          ))}
        </ul>
        {props.extra}
        {props.action}
      </CardContent>
    </Card>
  )
}
