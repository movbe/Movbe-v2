'use client'

import { Check, Loader2, Minus, Plus } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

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
  highlightKeys?: string[]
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

const FREE_HIGHLIGHTS = ['videos', 'voice', 'brand'].map(
  key => `billing.plans.highlights.free.${key}`
)
const ENTERPRISE_HIGHLIGHTS = ['allBusiness', 'privatePreviews', 'voice', 'support'].map(
  key => `billing.plans.highlights.enterprise.${key}`
)

export default function PricingPage() {
  const { user, loading: authLoading } = useAuth()
  const router = useRouter()
  const { toast } = useToast()
  const { t, i18n } = useTranslation()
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
    if (isUpgrade(tier) && !window.confirm(t('billing.pricing.upgradeConfirm'))) {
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
        if (!res.ok) throw new Error(data.error || t('billing.pricing.changeFailed'))
        if (data.checkoutUrl) {
          window.location.assign(data.checkoutUrl)
          return
        }
        toast({
          title: t('billing.pricing.changeSaved'),
          description: t('billing.pricing.changeSavedDescription'),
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
      if (!res.ok) throw new Error(data.error || t('billing.pricing.checkoutFailed'))
      window.location.assign(data.checkoutUrl)
    } catch (err) {
      toast({
        title: t('common.error'),
        description: err instanceof Error ? err.message : t('billing.errors.tryAgain'),
        variant: 'destructive',
      })
      setBusy(null)
    }
  }

  const currentTier = overview?.plan.planTier ?? (user ? null : null)

  const isCurrentChoice = (tier: PaidPlanTier) =>
    active?.planTier === tier && (tier !== 'business' || active.seats === seats)

  const actionLabel = (tier: PaidPlanTier) => {
    if (isCurrentChoice(tier)) return t('billing.pricing.currentPlan')
    if (active)
      return tier === 'business' && active.planTier === 'business'
        ? t('billing.pricing.updateSeats')
        : t('billing.pricing.switchPlan')
    return t('billing.pricing.subscribe')
  }

  return (
    <PageShell wide>
      <div className='text-center space-y-2'>
        <h1 className='text-3xl md:text-4xl font-bold'>{t('billing.pricing.title')}</h1>
        <p className='text-muted-foreground'>{t('billing.pricing.subtitle')}</p>
        {pricing && pricing.currency !== 'USD' && (
          <p className='text-xs text-muted-foreground'>
            {t('billing.pricing.currencyNote', { currency: pricing.currency })}
          </p>
        )}
      </div>

      {user && pricing?.paymentsEnabled && (
        <div className='mx-auto max-w-sm space-y-1.5'>
          <Label htmlFor='payer-email'>{t('billing.pricing.payerEmail')}</Label>
          <Input
            id='payer-email'
            type='email'
            value={payerEmail}
            onChange={e => setPayerEmail(e.target.value)}
          />
          <p className='text-xs text-muted-foreground'>{t('billing.pricing.payerEmailHelp')}</p>
        </div>
      )}

      <div className='grid gap-4 md:grid-cols-2 xl:grid-cols-5'>
        <PlanCard
          name='Free'
          price='USD 0'
          highlights={FREE_HIGHLIGHTS.map(key => t(key))}
          current={currentTier === 'free'}
          action={
            <Button variant='outline' className='w-full' asChild>
              <Link href='/share'>
                {user ? t('billing.pricing.startSharing') : t('billing.pricing.createFreeAccount')}
              </Link>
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
              perMonth={t('billing.plans.perMonth')}
              priceNote={
                p.perSeat
                  ? t('billing.pricing.perSeat', { price: `USD ${p.usdPerMonth}` })
                  : undefined
              }
              charge={
                pricing && pricing.currency !== 'USD'
                  ? t('billing.pricing.chargePerMonth', {
                      amount: formatMoney(p.chargePerUnit * units, pricing.currency, i18n.language),
                    })
                  : undefined
              }
              highlights={p.highlightKeys ? p.highlightKeys.map(key => t(key)) : p.highlights}
              featured={p.tier === 'pro'}
              current={currentTier === p.tier}
              extra={
                p.perSeat ? (
                  <div className='flex items-center justify-between rounded-lg border px-3 py-2'>
                    <span className='text-sm'>{t('billing.pricing.seats')}</span>
                    <div className='flex items-center gap-2'>
                      <Button
                        type='button'
                        size='icon'
                        variant='ghost'
                        className='h-7 w-7'
                        onClick={() => setSeats(s => Math.max(1, s - 1))}
                        aria-label={t('billing.pricing.removeSeat')}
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
                        aria-label={t('billing.pricing.addSeat')}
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
                  disabled={!pricing?.paymentsEnabled || busy !== null || isCurrentChoice(p.tier)}
                  onClick={() => choose(p.tier)}
                >
                  {busy === p.tier && <Loader2 className='h-4 w-4 animate-spin' />}
                  <span>{pricing?.paymentsEnabled ? label : t('billing.pricing.comingSoon')}</span>
                </Button>
              }
            />
          )
        })}

        <PlanCard
          name='Enterprise'
          price={t('billing.plans.enterprisePrice')}
          highlights={ENTERPRISE_HIGHLIGHTS.map(key => t(key))}
          current={currentTier === 'enterprise'}
          action={
            <Button variant='outline' className='w-full' asChild>
              <Link href='/contact'>{t('billing.pricing.contactSales')}</Link>
            </Button>
          }
        />
      </div>

      <p className='text-center text-xs text-muted-foreground'>
        {t('billing.pricing.footerBefore')}{' '}
        <Link href='/billing' className='underline'>
          {t('billing.pricing.footerLink')}
        </Link>
        {t('billing.pricing.footerAfter')}
      </p>
    </PageShell>
  )
}

function PlanCard(props: {
  name: string
  price: string
  /** Suffix shown after a monthly price, e.g. "/mes" */
  perMonth?: string
  priceNote?: string
  charge?: string
  highlights: string[]
  featured?: boolean
  current?: boolean
  extra?: React.ReactNode
  action: React.ReactNode
}) {
  const { t } = useTranslation()
  return (
    <Card className={`flex flex-col ${props.featured ? 'border-primary shadow-md' : ''}`}>
      <CardHeader className='space-y-1'>
        <div className='flex flex-wrap items-center justify-between gap-2'>
          <CardTitle className='text-lg'>{props.name}</CardTitle>
          {props.current ? (
            <Badge variant='secondary'>{t('billing.pricing.currentBadge')}</Badge>
          ) : props.featured ? (
            <Badge>{t('billing.pricing.recommended')}</Badge>
          ) : null}
        </div>
        <CardDescription className='space-y-0.5'>
          <span className='block text-2xl font-bold text-foreground'>
            {props.price}
            {props.perMonth && (
              <span className='text-sm font-normal text-muted-foreground'>{props.perMonth}</span>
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
