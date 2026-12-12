'use client'

import { Check, Copy, Link2, Loader2, LogOut, Trash2, UserMinus, Users } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'

import { formatMoney, PageShell } from '@/components/billing/PageShell'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/contexts/AuthContext'
import { authFetch } from '@/lib/auth/authFetch'
import { useToast } from '@/lib/hooks/use-toast'
import type { SubscriptionRecord, TeamView } from '@/lib/billing/store'

interface Overview {
  plan: {
    planTier: string
    usedThisMonth: number
    monthlyLimit: number | null
  }
  subscription: (SubscriptionRecord & { active: boolean }) | null
  team: TeamView | null
  isTeamOwner: boolean
}

const PLAN_NAMES: Record<string, string> = {
  free: 'Free',
  personal: 'Personal',
  pro: 'Pro',
  business: 'Business',
  enterprise: 'Enterprise',
}

const STATUS_LABELS: Record<string, string> = {
  authorized: 'Activa',
  paused: 'Pausada (revisa tu medio de pago en Mercado Pago)',
  cancelled: 'Cancelada',
  pending: 'Pendiente de pago',
}

const fmtDate = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' })
    : '—'

export default function BillingPage() {
  const { user, loading: authLoading } = useAuth()
  const { toast } = useToast()
  const router = useRouter()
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

  const call = async (key: string, url: string, init: RequestInit, success?: string) => {
    setBusy(key)
    try {
      const res = await authFetch(url, {
        ...init,
        headers: { 'Content-Type': 'application/json', ...(init.headers || {}) },
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error || 'No se pudo completar la acción.')
      if (success) toast({ title: success })
      await load()
      return body
    } catch (err) {
      toast({
        title: 'Error',
        description: err instanceof Error ? err.message : 'Intenta de nuevo.',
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
            <CardTitle>Facturación</CardTitle>
            <CardDescription>Inicia sesión para ver y gestionar tu plan.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link href='/auth/login'>Iniciar sesión</Link>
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
            <CardTitle>Facturación</CardTitle>
            <CardDescription>No pudimos cargar tu plan. Intenta de nuevo.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              onClick={() => {
                setLoading(true)
                load().catch(() => setLoading(false))
              }}
            >
              Reintentar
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
  const seatsUsed = team ? team.members.length + (team.invites?.length ?? 0) : 0
  const origin = typeof window !== 'undefined' ? window.location.origin : ''

  return (
    <PageShell>
      <div>
        <h1 className='text-2xl md:text-3xl font-bold'>Facturación</h1>
        <p className='text-sm text-muted-foreground mt-1'>Tu plan, pagos y equipo.</p>
      </div>

      <Card>
        <CardHeader>
          <div className='flex items-center justify-between gap-2'>
            <CardTitle className='text-lg'>
              Plan {PLAN_NAMES[data.plan.planTier] ?? data.plan.planTier}
            </CardTitle>
            {sub && (
              <Badge variant='secondary'>
                {awaitingPayment ? 'Confirmando pago' : (STATUS_LABELS[sub.status] ?? sub.status)}
              </Badge>
            )}
          </div>
          <CardDescription>
            {data.plan.monthlyLimit !== null
              ? `${data.plan.usedThisMonth} de ${data.plan.monthlyLimit} videos con voz este mes.`
              : 'Videos con voz ilimitados.'}
          </CardDescription>
        </CardHeader>
        <CardContent className='space-y-4 text-sm'>
          {sub ? (
            <>
              <div className='grid grid-cols-2 gap-3'>
                <div>
                  <p className='text-muted-foreground text-xs'>Suscripción</p>
                  <p className='font-medium'>
                    {PLAN_NAMES[sub.planTier]}
                    {sub.planTier === 'business' ? ` · ${sub.seats} asientos` : ''}
                  </p>
                </div>
                <div>
                  <p className='text-muted-foreground text-xs'>Valor mensual</p>
                  <p className='font-medium'>{formatMoney(sub.amount, sub.currency)}</p>
                </div>
                <div>
                  <p className='text-muted-foreground text-xs'>
                    {sub.status === 'cancelled' ? 'Acceso hasta' : 'Próximo cobro'}
                  </p>
                  <p className='font-medium'>
                    {fmtDate(sub.status === 'cancelled' ? sub.accessUntil : sub.nextPaymentAt)}
                  </p>
                </div>
                <div>
                  <p className='text-muted-foreground text-xs'>Último pago</p>
                  <p className='font-medium'>{fmtDate(sub.lastPaymentAt)}</p>
                </div>
              </div>
              {sub.nextPlanTier && sub.status === 'authorized' && (
                <p className='rounded-lg border px-3 py-2 text-xs text-muted-foreground'>
                  Con tu próximo pago cambias a {PLAN_NAMES[sub.nextPlanTier]}
                  {sub.nextPlanTier === 'business' ? ` (${sub.nextSeats} asientos)` : ''}. Hasta
                  entonces conservas tu plan actual.
                </p>
              )}
              <div className='flex flex-wrap gap-2'>
                <Button asChild variant='outline' size='sm'>
                  <Link href='/pricing'>Cambiar de plan</Link>
                </Button>
                {(sub.status === 'authorized' || sub.status === 'paused') && (
                  <Button
                    variant='ghost'
                    size='sm'
                    className='text-destructive'
                    disabled={busy !== null}
                    onClick={() => {
                      if (
                        window.confirm(
                          '¿Cancelar tu suscripción? Conservas tu plan hasta el final del periodo que ya pagaste.'
                        )
                      ) {
                        call(
                          'cancel',
                          '/api/v1/billing/cancel',
                          { method: 'POST' },
                          'Suscripción cancelada'
                        )
                      }
                    }}
                  >
                    {busy === 'cancel' && <Loader2 className='h-4 w-4 animate-spin mr-1' />}
                    Cancelar suscripción
                  </Button>
                )}
                {sub.status === 'cancelled' && (
                  <Button asChild size='sm'>
                    <Link href='/pricing'>Volver a suscribirme</Link>
                  </Button>
                )}
              </div>
            </>
          ) : (
            <div className='flex flex-wrap items-center justify-between gap-3'>
              <p className='text-muted-foreground'>
                {team && !isOwner
                  ? 'Tu acceso Business lo paga tu equipo.'
                  : 'No tienes una suscripción de pago.'}
              </p>
              <Button asChild size='sm'>
                <Link href='/pricing'>Ver planes</Link>
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {team && (
        <Card>
          <CardHeader>
            <div className='flex items-center justify-between gap-2'>
              <CardTitle className='text-lg flex items-center gap-2'>
                <Users className='h-5 w-5' />
                Equipo
              </CardTitle>
              <Badge variant={team.active ? 'secondary' : 'destructive'}>
                {team.active ? 'Business activo' : 'Business inactivo'}
              </Badge>
            </div>
            <CardDescription>
              {isOwner
                ? `${seatsUsed} de ${team.seats} asientos en uso (personas e invitaciones pendientes).`
                : 'Eres parte de un equipo Business: tienes todas sus funciones.'}
            </CardDescription>
          </CardHeader>
          <CardContent className='space-y-5 text-sm'>
            <ul className='divide-y rounded-lg border'>
              {team.members.map(m => (
                <li key={m.userId} className='flex items-center justify-between gap-2 px-3 py-2'>
                  <div className='min-w-0'>
                    <p className='font-medium truncate'>
                      {m.name || m.email || 'Miembro'}
                      {m.userId === user.uid ? ' (tú)' : ''}
                    </p>
                    {m.email && m.name && (
                      <p className='text-xs text-muted-foreground truncate'>{m.email}</p>
                    )}
                  </div>
                  <div className='flex items-center gap-2 shrink-0'>
                    {m.role === 'owner' && <Badge variant='outline'>Dueño</Badge>}
                    {isOwner && m.role !== 'owner' && (
                      <Button
                        size='icon'
                        variant='ghost'
                        className='h-8 w-8'
                        title='Quitar del equipo'
                        disabled={busy !== null}
                        onClick={() => {
                          if (window.confirm('¿Quitar a esta persona del equipo?')) {
                            call(
                              `rm-${m.userId}`,
                              `/api/v1/team/members/${encodeURIComponent(m.userId)}`,
                              { method: 'DELETE' },
                              'Miembro eliminado'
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
                  <p className='font-medium'>Invitar a alguien</p>
                  <p className='text-xs text-muted-foreground'>
                    Crea un link de invitación de un solo uso y envíaselo. Ocupa un asiento hasta
                    que se use o lo elimines.
                  </p>
                  <div className='flex gap-2'>
                    <Input
                      value={inviteLabel}
                      onChange={e => setInviteLabel(e.target.value)}
                      placeholder='Para quién (opcional), ej: Laura – ventas'
                      maxLength={80}
                    />
                    <Button
                      className='gap-1.5 shrink-0'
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
                      <span>Crear link</span>
                    </Button>
                  </div>
                  {seatsUsed >= team.seats && (
                    <p className='text-xs text-amber-600'>
                      No quedan asientos libres. Agrega asientos abajo.
                    </p>
                  )}
                  {lastInviteUrl && (
                    <p className='text-xs text-emerald-600'>
                      Link copiado. Envíalo por WhatsApp o correo.
                    </p>
                  )}
                </div>

                {team.invites && team.invites.length > 0 && (
                  <div className='space-y-2'>
                    <p className='font-medium'>Invitaciones pendientes</p>
                    <ul className='divide-y rounded-lg border'>
                      {team.invites.map(inv => {
                        const url = `${origin}/team/join?token=${encodeURIComponent(inv.token)}`
                        return (
                          <li
                            key={inv.id}
                            className='flex items-center justify-between gap-2 px-3 py-2'
                          >
                            <div className='min-w-0'>
                              <p className='truncate'>{inv.label || 'Invitación'}</p>
                              <p className='text-xs text-muted-foreground'>
                                Vence el {fmtDate(inv.expiresAt)}
                              </p>
                            </div>
                            <div className='flex gap-1 shrink-0'>
                              <Button
                                size='icon'
                                variant='ghost'
                                className='h-8 w-8'
                                title='Copiar link'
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
                                title='Eliminar invitación'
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
                    <p className='font-medium'>Asientos</p>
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
                            'Cambio programado para tu próximo pago'
                          )
                          if (body) setSeatDraft(null)
                        }}
                      >
                        {busy === 'seats' && <Loader2 className='h-4 w-4 animate-spin mr-1' />}
                        Actualizar
                      </Button>
                    </div>
                    <p className='text-xs text-muted-foreground'>
                      Para agregar asientos pagas el nuevo valor ahora. Si quitas, el cambio aplica
                      con tu próximo pago.
                    </p>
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
                  if (window.confirm('¿Eliminar el equipo? Se quitará a todas las personas.')) {
                    call('leave', '/api/v1/team/leave', { method: 'POST' }, 'Equipo eliminado')
                  }
                }}
              >
                <Trash2 className='h-4 w-4' />
                Eliminar equipo
              </Button>
            )}

            {!isOwner && (
              <Button
                variant='ghost'
                size='sm'
                className='text-destructive gap-1.5'
                disabled={busy !== null}
                onClick={() => {
                  if (window.confirm('¿Salir del equipo? Perderás el acceso Business.')) {
                    call('leave', '/api/v1/team/leave', { method: 'POST' }, 'Saliste del equipo')
                  }
                }}
              >
                <LogOut className='h-4 w-4' />
                Salir del equipo
              </Button>
            )}
          </CardContent>
        </Card>
      )}
    </PageShell>
  )
}
