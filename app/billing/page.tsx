'use client'

import {
  AlertTriangle,
  Check,
  Copy,
  Link2,
  Loader2,
  LogOut,
  Receipt,
  Trash2,
  UserMinus,
  Users,
} from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { formatMoney, PageShell } from '@/components/billing/PageShell'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/contexts/AuthContext'
import { authFetch } from '@/lib/auth/authFetch'
import { useToast } from '@/lib/hooks/use-toast'
import type { PaymentRecord, SubscriptionRecord, TeamView } from '@/lib/billing/store'

interface Overview {
  plan: {
    planTier: string
    usedThisMonth: number
    monthlyLimit: number | null
  }
  subscription: (SubscriptionRecord & { active: boolean }) | null
  team: TeamView | null
  payments: PaymentRecord[]
  isTeamOwner: boolean
}

const CHARGE_BADGE: Record<string, 'secondary' | 'outline' | 'destructive'> = {
  approved: 'secondary',
  pending: 'outline',
  failed: 'destructive',
  refunded: 'outline',
}

const PLAN_NAMES: Record<string, string> = {
  free: 'Free',
  personal: 'Personal',
  pro: 'Pro',
  business: 'Business',
  enterprise: 'Enterprise',
}

const STATUSES = ['authorized', 'paused', 'cancelled', 'pending']

export default function BillingPage() {
  const { user, loading: authLoading } = useAuth()
  const { toast } = useToast()
  const router = useRouter()
  const { t, i18n } = useTranslation()
  const [data, setData] = useState<Overview | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [inviteLabel, setInviteLabel] = useState('')
  const [lastInviteUrl, setLastInviteUrl] = useState<string | null>(null)
  const [copied, setCopied] = useState<string | null>(null)
  const [seatDraft, setSeatDraft] = useState<number | null>(null)

  const load = useCallback(async () => {
    const res = await authFetch('/api/v1/billing')
    setData(res.ok ? await res.json() : null)
    setLoading(false)
  }, [])

  useEffect(() => {
    if (authLoading) return
    if (!user) {
      setLoading(false)
      return
    }
    load().catch(() => setLoading(false))
  }, [authLoading, user, load])

  const dateLocale = i18n.language.startsWith('en') ? 'en-US' : 'es-CO'
  const fmtDate = (iso: string | null) =>
    iso
      ? new Date(iso).toLocaleDateString(dateLocale, {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        })
      : '—'
  const seatCount = (count: number | null) => t('billing.page.seatCount', { count: count ?? 1 })

  const call = async (key: string, url: string, init: RequestInit, success?: string) => {
    setBusy(key)
    try {
      const res = await authFetch(url, {
        ...init,
        headers: { 'Content-Type': 'application/json', ...(init.headers || {}) },
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error || t('billing.page.actionFailed'))
      if (success) toast({ title: success })
      await load()
      return body
    } catch (err) {
      toast({
        title: t('common.error'),
        description: err instanceof Error ? err.message : t('billing.errors.tryAgain'),
        variant: 'destructive',
      })
      return null
    } finally {
      setBusy(null)
    }
  }

  const copy = async (text: string, key: string) => {
    await navigator.clipboard.writeText(text).catch(() => {})
    setCopied(key)
    setTimeout(() => setCopied(null), 2000)
  }

  if (authLoading || loading) {
    return (
      <PageShell>
        <div className='flex justify-center py-16'>
          <Loader2 className='h-6 w-6 animate-spin text-muted-foreground' />
        </div>
      </PageShell>
    )
  }

  if (!user) {
    return (
      <PageShell>
        <Card>
          <CardHeader>
            <CardTitle>{t('billing.page.title')}</CardTitle>
            <CardDescription>{t('billing.page.signInPrompt')}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link href='/auth/login'>{t('billing.page.signIn')}</Link>
            </Button>
          </CardContent>
        </Card>
      </PageShell>
    )
  }

  if (!data) {
    return (
      <PageShell>
        <Card>
          <CardHeader>
            <CardTitle>{t('billing.page.title')}</CardTitle>
            <CardDescription>{t('billing.page.loadFailed')}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              onClick={() => {
                setLoading(true)
                load().catch(() => setLoading(false))
              }}
            >
              {t('billing.page.retry')}
            </Button>
          </CardContent>
        </Card>
      </PageShell>
    )
  }

  const sub = data.subscription
  const team = data.team
  const isOwner = data.isTeamOwner
  const awaitingPayment = sub?.status === 'authorized' && !sub.active
  const payments = data.payments ?? []
  // Mercado Pago is still retrying a renewal that failed: the customer can fix the card now
  const lastChargeFailed =
    sub?.status === 'authorized' &&
    payments[0]?.status === 'failed' &&
    payments[0].subscriptionId === sub.id
  const seatsUsed = team ? team.members.length + (team.invites?.length ?? 0) : 0
  const origin = typeof window !== 'undefined' ? window.location.origin : ''

  return (
    <PageShell>
      <div>
        <h1 className='text-2xl md:text-3xl font-bold'>{t('billing.page.title')}</h1>
        <p className='text-sm text-muted-foreground mt-1'>{t('billing.page.subtitle')}</p>
      </div>

      <Card>
        <CardHeader>
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <CardTitle className='text-lg'>
              {t('billing.page.planTitle', {
                name: PLAN_NAMES[data.plan.planTier] ?? data.plan.planTier,
              })}
            </CardTitle>
            {sub && (
              <Badge variant='secondary'>
                {awaitingPayment
                  ? t('billing.status.confirming')
                  : STATUSES.includes(sub.status)
                    ? t(`billing.status.${sub.status}`)
                    : sub.status}
              </Badge>
            )}
          </div>
          <CardDescription>
            {data.plan.monthlyLimit !== null
              ? t('billing.page.usage', {
                  used: data.plan.usedThisMonth,
                  limit: data.plan.monthlyLimit,
                })
              : t('billing.page.unlimited')}
          </CardDescription>
        </CardHeader>
        <CardContent className='space-y-4 text-sm'>
          {sub ? (
            <>
              <div className='grid grid-cols-1 gap-3 min-[400px]:grid-cols-2'>
                <div>
                  <p className='text-muted-foreground text-xs'>{t('billing.page.subscription')}</p>
                  <p className='font-medium'>
                    {PLAN_NAMES[sub.planTier]}
                    {sub.planTier === 'business' ? ` · ${seatCount(sub.seats)}` : ''}
                  </p>
                </div>
                <div>
                  <p className='text-muted-foreground text-xs'>{t('billing.page.monthlyAmount')}</p>
                  <p className='font-medium'>
                    {formatMoney(sub.amount, sub.currency, i18n.language)}
                  </p>
                </div>
                <div>
                  <p className='text-muted-foreground text-xs'>
                    {sub.status === 'cancelled'
                      ? t('billing.page.accessUntil')
                      : t('billing.page.nextCharge')}
                  </p>
                  <p className='font-medium'>
                    {fmtDate(sub.status === 'cancelled' ? sub.accessUntil : sub.nextPaymentAt)}
                  </p>
                </div>
                <div>
                  <p className='text-muted-foreground text-xs'>{t('billing.page.lastPayment')}</p>
                  <p className='font-medium'>{fmtDate(sub.lastPaymentAt)}</p>
                </div>
              </div>
              {lastChargeFailed && (
                <p className='flex gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-400'>
                  <AlertTriangle className='h-4 w-4 shrink-0' />
                  <span>{t('billing.page.lastChargeFailed')}</span>
                </p>
              )}
              {sub.nextPlanTier && sub.status === 'authorized' && (
                <p className='rounded-lg border px-3 py-2 text-xs text-muted-foreground'>
                  {t('billing.page.nextPlanChange', {
                    plan:
                      PLAN_NAMES[sub.nextPlanTier] +
                      (sub.nextPlanTier === 'business' ? ` (${seatCount(sub.nextSeats)})` : ''),
                  })}
                </p>
              )}
              <div className='flex flex-wrap gap-2'>
                <Button asChild variant='outline' size='sm'>
                  <Link href='/pricing'>{t('billing.page.changePlan')}</Link>
                </Button>
                {(sub.status === 'authorized' || sub.status === 'paused') && (
                  <Button
                    variant='ghost'
                    size='sm'
                    className='text-destructive'
                    disabled={busy !== null}
                    onClick={() => {
                      if (window.confirm(t('billing.page.cancelConfirm'))) {
                        call(
                          'cancel',
                          '/api/v1/billing/cancel',
                          { method: 'POST' },
                          t('billing.page.cancelled')
                        )
                      }
                    }}
                  >
                    {busy === 'cancel' && <Loader2 className='h-4 w-4 animate-spin mr-1' />}
                    {t('billing.page.cancelSubscription')}
                  </Button>
                )}
                {sub.status === 'cancelled' && (
                  <Button asChild size='sm'>
                    <Link href='/pricing'>{t('billing.page.resubscribe')}</Link>
                  </Button>
                )}
              </div>
            </>
          ) : (
            <div className='flex flex-wrap items-center justify-between gap-3'>
              <p className='text-muted-foreground'>
                {team && !isOwner ? t('billing.page.paidByTeam') : t('billing.page.noSubscription')}
              </p>
              <Button asChild size='sm'>
                <Link href='/pricing'>{t('billing.page.viewPlans')}</Link>
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {payments.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className='text-lg flex items-center gap-2'>
              <Receipt className='h-5 w-5' />
              {t('billing.page.historyTitle')}
            </CardTitle>
          </CardHeader>
          <CardContent className='text-sm'>
            <ul className='divide-y rounded-lg border'>
              {payments.map(p => (
                <li key={p.id} className='flex items-center justify-between gap-3 px-3 py-2'>
                  <div className='min-w-0'>
                    <p className='font-medium'>{fmtDate(p.chargedAt)}</p>
                    <p className='text-xs text-muted-foreground truncate'>
                      {p.planTier ? PLAN_NAMES[p.planTier] : '—'}
                      {p.planTier === 'business' ? ` · ${seatCount(p.seats)}` : ''}
                    </p>
                  </div>
                  <div className='flex items-center gap-2 shrink-0'>
                    <span className='tabular-nums'>
                      {p.amount !== null ? formatMoney(p.amount, p.currency, i18n.language) : '—'}
                    </span>
                    <Badge variant={CHARGE_BADGE[p.status] ?? 'outline'}>
                      {t(`billing.chargeStatus.${p.status}`)}
                    </Badge>
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {team && (
        <Card>
          <CardHeader>
            <div className='flex flex-wrap items-center justify-between gap-2'>
              <CardTitle className='text-lg flex items-center gap-2'>
                <Users className='h-5 w-5' />
                {t('billing.page.team')}
              </CardTitle>
              <Badge variant={team.active ? 'secondary' : 'destructive'}>
                {team.active
                  ? t('billing.page.businessActive')
                  : t('billing.page.businessInactive')}
              </Badge>
            </div>
            <CardDescription>
              {isOwner
                ? t('billing.page.seatsUsed', { used: seatsUsed, total: team.seats })
                : t('billing.page.teamMember')}
            </CardDescription>
          </CardHeader>
          <CardContent className='space-y-5 text-sm'>
            <ul className='divide-y rounded-lg border'>
              {team.members.map(m => (
                <li key={m.userId} className='flex items-center justify-between gap-2 px-3 py-2'>
                  <div className='min-w-0'>
                    <p className='font-medium truncate'>
                      {m.name || m.email || t('billing.page.member')}
                      {m.userId === user.uid ? t('billing.page.you') : ''}
                    </p>
                    {m.email && m.name && (
                      <p className='text-xs text-muted-foreground truncate'>{m.email}</p>
                    )}
                  </div>
                  <div className='flex items-center gap-2 shrink-0'>
                    {m.role === 'owner' && (
                      <Badge variant='outline'>{t('billing.page.owner')}</Badge>
                    )}
                    {isOwner && m.role !== 'owner' && (
                      <Button
                        size='icon'
                        variant='ghost'
                        className='h-8 w-8'
                        title={t('billing.page.removeMember')}
                        aria-label={t('billing.page.removeMember')}
                        disabled={busy !== null}
                        onClick={() => {
                          if (window.confirm(t('billing.page.removeMemberConfirm'))) {
                            call(
                              `rm-${m.userId}`,
                              `/api/v1/team/members/${encodeURIComponent(m.userId)}`,
                              { method: 'DELETE' },
                              t('billing.page.memberRemoved')
                            )
                          }
                        }}
                      >
                        <UserMinus className='h-4 w-4' />
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>

            {isOwner && (
              <>
                <div className='space-y-2'>
                  <p className='font-medium'>{t('billing.page.inviteTitle')}</p>
                  <p className='text-xs text-muted-foreground'>{t('billing.page.inviteHelp')}</p>
                  <div className='flex flex-col gap-2 sm:flex-row'>
                    <Input
                      value={inviteLabel}
                      onChange={e => setInviteLabel(e.target.value)}
                      placeholder={t('billing.page.invitePlaceholder')}
                      maxLength={80}
                    />
                    <Button
                      className='gap-1.5 shrink-0 w-full sm:w-auto'
                      disabled={busy !== null || !team.active || seatsUsed >= team.seats}
                      onClick={async () => {
                        const body = await call('invite', '/api/v1/team/invites', {
                          method: 'POST',
                          body: JSON.stringify({ label: inviteLabel }),
                        })
                        if (body?.joinUrl) {
                          setLastInviteUrl(body.joinUrl)
                          setInviteLabel('')
                          copy(body.joinUrl, 'new')
                        }
                      }}
                    >
                      {busy === 'invite' ? (
                        <Loader2 className='h-4 w-4 animate-spin' />
                      ) : (
                        <Link2 className='h-4 w-4' />
                      )}
                      <span>{t('billing.page.createLink')}</span>
                    </Button>
                  </div>
                  {seatsUsed >= team.seats && (
                    <p className='text-xs text-amber-600'>{t('billing.page.noFreeSeats')}</p>
                  )}
                  {lastInviteUrl && (
                    <p className='text-xs text-emerald-600'>{t('billing.page.linkCopied')}</p>
                  )}
                </div>

                {team.invites && team.invites.length > 0 && (
                  <div className='space-y-2'>
                    <p className='font-medium'>{t('billing.page.pendingInvites')}</p>
                    <ul className='divide-y rounded-lg border'>
                      {team.invites.map(inv => {
                        const url = `${origin}/team/join?token=${encodeURIComponent(inv.token)}`
                        return (
                          <li
                            key={inv.id}
                            className='flex items-center justify-between gap-2 px-3 py-2'
                          >
                            <div className='min-w-0'>
                              <p className='truncate'>{inv.label || t('billing.page.invite')}</p>
                              <p className='text-xs text-muted-foreground'>
                                {t('billing.page.expires', { date: fmtDate(inv.expiresAt) })}
                              </p>
                            </div>
                            <div className='flex gap-1 shrink-0'>
                              <Button
                                size='icon'
                                variant='ghost'
                                className='h-8 w-8'
                                title={t('billing.page.copyLink')}
                                aria-label={t('billing.page.copyLink')}
                                onClick={() => copy(url, inv.id)}
                              >
                                {copied === inv.id ? (
                                  <Check className='h-4 w-4' />
                                ) : (
                                  <Copy className='h-4 w-4' />
                                )}
                              </Button>
                              <Button
                                size='icon'
                                variant='ghost'
                                className='h-8 w-8'
                                title={t('billing.page.deleteInvite')}
                                aria-label={t('billing.page.deleteInvite')}
                                disabled={busy !== null}
                                onClick={() =>
                                  call(`inv-${inv.id}`, `/api/v1/team/invites/${inv.id}`, {
                                    method: 'DELETE',
                                  })
                                }
                              >
                                <Trash2 className='h-4 w-4' />
                              </Button>
                            </div>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                )}

                {sub?.planTier === 'business' && sub.status === 'authorized' && (
                  <div className='space-y-2'>
                    <p className='font-medium'>{t('billing.page.seats')}</p>
                    <div className='flex items-center gap-2'>
                      <Input
                        type='number'
                        min={Math.max(1, seatsUsed)}
                        max={500}
                        value={seatDraft ?? team.seats}
                        onChange={e => setSeatDraft(Number(e.target.value))}
                        className='w-24'
                      />
                      <Button
                        variant='outline'
                        disabled={
                          busy !== null ||
                          seatDraft === null ||
                          seatDraft === team.seats ||
                          seatDraft < 1
                        }
                        onClick={async () => {
                          // More seats need a payment, which starts on the pricing page
                          if (seatDraft !== null && seatDraft > team.seats) {
                            router.push(`/pricing?seats=${seatDraft}`)
                            return
                          }
                          const body = await call(
                            'seats',
                            '/api/v1/billing/change',
                            {
                              method: 'POST',
                              body: JSON.stringify({ plan: 'business', seats: seatDraft }),
                            },
                            t('billing.page.seatsScheduled')
                          )
                          if (body) setSeatDraft(null)
                        }}
                      >
                        {busy === 'seats' && <Loader2 className='h-4 w-4 animate-spin mr-1' />}
                        {t('billing.page.update')}
                      </Button>
                    </div>
                    <p className='text-xs text-muted-foreground'>{t('billing.page.seatsHelp')}</p>
                  </div>
                )}
              </>
            )}

            {isOwner && !team.active && (
              <Button
                variant='ghost'
                size='sm'
                className='text-destructive gap-1.5'
                disabled={busy !== null}
                onClick={() => {
                  if (window.confirm(t('billing.page.deleteTeamConfirm'))) {
                    call(
                      'leave',
                      '/api/v1/team/leave',
                      { method: 'POST' },
                      t('billing.page.teamDeleted')
                    )
                  }
                }}
              >
                <Trash2 className='h-4 w-4' />
                {t('billing.page.deleteTeam')}
              </Button>
            )}

            {!isOwner && (
              <Button
                variant='ghost'
                size='sm'
                className='text-destructive gap-1.5'
                disabled={busy !== null}
                onClick={() => {
                  if (window.confirm(t('billing.page.leaveTeamConfirm'))) {
                    call(
                      'leave',
                      '/api/v1/team/leave',
                      { method: 'POST' },
                      t('billing.page.leftTeam')
                    )
                  }
                }}
              >
                <LogOut className='h-4 w-4' />
                {t('billing.page.leaveTeam')}
              </Button>
            )}
          </CardContent>
        </Card>
      )}
    </PageShell>
  )
}
