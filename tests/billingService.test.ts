import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { FakeSupabase } from './helpers/fakeSupabase'

let db: FakeSupabase
vi.mock('@/lib/supabase/server', () => ({ getSupabaseAdminClient: () => db }))

import {
  applyPreapproval,
  cancelAllSubscriptions,
  changePlan,
  reconcileSubscriptions,
  refreshPreapproval,
  startCheckout,
} from '@/lib/billing/service'
import {
  acceptTeamInvite,
  createTeamInvite,
  getCurrentSubscription,
  getEffectivePlanTier,
  leaveTeam,
  listPayments,
} from '@/lib/billing/store'
import { getPreapproval, type AuthorizedPayment, type Preapproval } from '@/lib/billing/mercadopago'
import type { PaidPlanTier } from '@/lib/billing/plans'

const DAY = 86_400_000
const START = Date.parse('2026-12-01T12:00:00Z')

/** Fake Mercado Pago behind global fetch, so the real client code runs too. */
let mp: { subs: Map<string, Preapproval>; payments: AuthorizedPayment[]; refuseUpdates: boolean }

function fakeFetch(url: string, init: RequestInit = {}): Response {
  const { pathname, searchParams } = new URL(url)
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
  const body = init.body ? JSON.parse(String(init.body)) : {}
  if (pathname === '/preapproval' && init.method === 'POST') {
    const id = `pre-${mp.subs.size + 1}`
    const pre: Preapproval = {
      ...body,
      id,
      init_point: `https://mp.test/${id}`,
      // Mercado Pago can report a next payment date before anything was paid
      next_payment_date: new Date(Date.now() + 30 * DAY).toISOString(),
    }
    mp.subs.set(id, pre)
    return json(pre)
  }
  if (pathname === '/authorized_payments/search') {
    const id = searchParams.get('preapproval_id')
    return json({ results: mp.payments.filter(p => p.preapproval_id === id) })
  }
  const pre = mp.subs.get(pathname.split('/').pop()!)
  if (!pre) return json({ message: 'not found' }, 404)
  if (init.method === 'PUT') {
    if (mp.refuseUpdates || pre.status === 'cancelled') return json({ message: 'refused' }, 400)
    Object.assign(pre, body, { auto_recurring: { ...pre.auto_recurring, ...body.auto_recurring } })
  }
  return json(pre)
}

const req = (plan: PaidPlanTier, seats = 1, userId = 'ana') => ({
  userId,
  payerEmail: `${userId}@mp.test`,
  plan,
  seats,
  backUrl: 'https://movbe.test/billing/return',
})

/** The subscription id from a checkout URL. */
const idOf = (r: object) => (r as { checkoutUrl: string }).checkoutUrl.split('/').pop()!

const authorize = (id: string) => (mp.subs.get(id)!.status = 'authorized')

/** Mercado Pago collects (or fails to collect) a charge and notifies us. */
async function charge(id: string, paymentStatus = 'approved') {
  const payment: AuthorizedPayment = {
    id: mp.payments.length + 1,
    preapproval_id: id,
    status: 'processed',
    payment: { status: paymentStatus },
    transaction_amount: mp.subs.get(id)!.auto_recurring!.transaction_amount,
    debit_date: new Date().toISOString(),
  }
  mp.payments.push(payment)
  return refreshPreapproval(await getPreapproval(id))
}

async function buy(plan: PaidPlanTier, seats = 1, userId = 'ana') {
  const id = idOf(await startCheckout(req(plan, seats, userId)))
  authorize(id)
  await charge(id)
  return id
}

const later = (days: number) => vi.setSystemTime(Date.now() + days * DAY)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(START)
  db = new FakeSupabase()
  mp = { subs: new Map(), payments: [], refuseUpdates: false }
  vi.stubEnv('MP_ACCESS_TOKEN', 'test')
  vi.stubEnv('MP_CURRENCY', 'COP')
  vi.stubEnv('USD_COP_RATE', '4000')
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => fakeFetch(url, init))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('access follows confirmed payments', () => {
  it('grants the plan only once the first charge is collected', async () => {
    const id = idOf(await startCheckout(req('pro')))
    authorize(id)
    await refreshPreapproval(await getPreapproval(id))
    expect(await getEffectivePlanTier('ana')).toBe('free')
    await charge(id)
    expect(await getEffectivePlanTier('ana')).toBe('pro')
  })

  it('does not count a charge that failed every retry as paid', async () => {
    const id = idOf(await startCheckout(req('pro')))
    authorize(id)
    await charge(id, 'rejected')
    expect(await getEffectivePlanTier('ana')).toBe('free')
    expect((await getCurrentSubscription('ana'))!.lastPaymentAt).toBeNull()
  })

  it('keeps access through the retry window, then ends it even if still authorized', async () => {
    const id = await buy('pro')
    later(35)
    await charge(id, 'rejected')
    expect(await getEffectivePlanTier('ana')).toBe('pro')
    later(10)
    expect(await getEffectivePlanTier('ana')).toBe('free')
  })

  it('ignores the same payment delivered twice', async () => {
    const id = await buy('pro')
    const before = (await getCurrentSubscription('ana'))!.accessUntil
    later(3)
    await refreshPreapproval(await getPreapproval(id))
    expect((await getCurrentSubscription('ana'))!.accessUntil).toBe(before)
    expect(before).toBe('2027-01-01T12:00:00.000Z')
  })
})

describe('cancelling', () => {
  it('keeps what was paid for and nothing more', async () => {
    await buy('pro')
    expect(await cancelAllSubscriptions('ana')).toBe('2027-01-01T12:00:00.000Z')
    expect(await getEffectivePlanTier('ana')).toBe('pro')
    later(32)
    expect(await getEffectivePlanTier('ana')).toBe('free')
  })

  it('grants nothing when a never-paid checkout is cancelled', async () => {
    const id = idOf(await startCheckout(req('business', 500)))
    mp.subs.get(id)!.status = 'cancelled'
    await applyPreapproval(await getPreapproval(id))
    expect(await getEffectivePlanTier('ana')).toBe('free')
  })

  it('does not restore access to a subscription paused for non-payment', async () => {
    const id = await buy('pro')
    later(40)
    mp.subs.get(id)!.status = 'paused'
    mp.subs.get(id)!.next_payment_date = new Date(Date.now() + 20 * DAY).toISOString()
    await refreshPreapproval(await getPreapproval(id))
    expect(await cancelAllSubscriptions('ana')).toBeNull()
    expect(await getEffectivePlanTier('ana')).toBe('free')
  })
})

describe('changing plans', () => {
  it('does not give the higher plan until it is paid, then stops the old one', async () => {
    const personal = await buy('personal')
    const business = idOf(await changePlan(req('business', 500)))
    expect(await getEffectivePlanTier('ana')).toBe('personal')
    expect(mp.subs.get(personal)!.status).toBe('authorized')

    authorize(business)
    await charge(business)
    expect(await getEffectivePlanTier('ana')).toBe('business')
    expect(mp.subs.get(personal)!.status).toBe('cancelled')
    expect(db.rows('teams')[0].seats).toBe(500)
  })

  it('applies a downgrade with the next payment, not before', async () => {
    const id = await buy('pro')
    expect(await changePlan(req('personal'))).toMatchObject({ ok: true, amount: 24000 })
    expect(mp.subs.get(id)!.auto_recurring!.transaction_amount).toBe(24000)
    // Webhooks before the next charge change nothing
    await refreshPreapproval(await getPreapproval(id))
    expect(await getEffectivePlanTier('ana')).toBe('pro')
    later(31)
    await charge(id)
    expect((await getCurrentSubscription('ana'))!).toMatchObject({
      planTier: 'personal',
      nextPlanTier: null,
    })
    expect(await getEffectivePlanTier('ana')).toBe('personal')
  })

  it('can undo a scheduled downgrade', async () => {
    const id = await buy('pro')
    await changePlan(req('personal'))
    await changePlan(req('pro'))
    expect(mp.subs.get(id)!.auto_recurring!.transaction_amount).toBe(76000)
    expect((await getCurrentSubscription('ana'))!.nextPlanTier).toBeNull()
  })

  it('leaves no scheduled change behind when Mercado Pago refuses it', async () => {
    await buy('pro')
    mp.refuseUpdates = true
    await expect(changePlan(req('personal'))).rejects.toThrow()
    expect((await getCurrentSubscription('ana'))!.nextPlanTier).toBeNull()
  })

  it('lets a paused customer subscribe again and stops the paused one', async () => {
    const old = await buy('pro')
    later(45)
    mp.subs.get(old)!.status = 'paused'
    await refreshPreapproval(await getPreapproval(old))
    await buy('pro')
    expect(await getEffectivePlanTier('ana')).toBe('pro')
    expect(mp.subs.get(old)!.status).toBe('cancelled')
  })
})

describe('no double billing', () => {
  it('closes the previous unpaid checkout in Mercado Pago', async () => {
    const first = idOf(await startCheckout(req('pro')))
    await startCheckout(req('personal'))
    expect(mp.subs.get(first)!.status).toBe('cancelled')
  })

  it('recognises a checkout that was paid but not notified yet', async () => {
    const first = idOf(await startCheckout(req('pro')))
    authorize(first)
    await expect(startCheckout(req('pro'))).rejects.toMatchObject({ status: 409 })
    expect(mp.subs.get(first)!.status).toBe('authorized')
  })

  it('keeps only the newest when two subscriptions end up paid', async () => {
    const old = await buy('personal')
    const upgrade = idOf(await changePlan(req('pro')))
    authorize(upgrade)
    await charge(upgrade)
    // The old one is somehow alive again and gets charged
    mp.subs.get(old)!.status = 'authorized'
    later(1)
    await charge(old)
    expect(mp.subs.get(old)!.status).toBe('cancelled')
    expect(mp.subs.get(upgrade)!.status).toBe('authorized')
  })
})

describe('teams', () => {
  it('does not trap someone who abandoned a Business checkout', async () => {
    await buy('business', 2, 'boss')
    const invite = await createTeamInvite('boss', 'Ana')
    await startCheckout(req('business', 3, 'ana'))
    expect(db.rows('teams')).toHaveLength(1)
    await acceptTeamInvite('ana', invite.token)
    expect(await getEffectivePlanTier('ana')).toBe('business')
  })

  it('resizes the team when more seats are paid', async () => {
    await buy('business', 2)
    const bigger = idOf(await changePlan(req('business', 5)))
    expect(db.rows('teams')[0].seats).toBe(2)
    authorize(bigger)
    await charge(bigger)
    expect(db.rows('teams')).toHaveLength(1)
    expect(db.rows('teams')[0].seats).toBe(5)
  })

  it('never fills seats that were given up for the next period', async () => {
    await buy('business', 3)
    await changePlan(req('business', 1))
    await expect(createTeamInvite('ana', 'x')).rejects.toMatchObject({ status: 409 })
  })

  it('refuses an invite when the team has no seat left', async () => {
    await buy('business', 2)
    const invite = await createTeamInvite('ana', 'x')
    db.rows('teams')[0].seats = 1
    await expect(acceptTeamInvite('leo', invite.token)).rejects.toMatchObject({ status: 409 })
    expect(db.rows('team_invites')[0].used_by).toBeNull()
  })

  it('lets the owner delete the team only after Business ends', async () => {
    await buy('business', 2)
    await expect(leaveTeam('ana')).rejects.toMatchObject({ status: 409 })
    await cancelAllSubscriptions('ana')
    await expect(leaveTeam('ana')).rejects.toMatchObject({ status: 409 })
    later(32)
    await leaveTeam('ana')
    expect(db.rows('teams')).toHaveLength(0)
    expect(db.rows('team_members')).toHaveLength(0)
  })
})

describe('payment history', () => {
  it('records every charge attempt, failed ones too, once each', async () => {
    const id = await buy('pro')
    later(31)
    await charge(id, 'rejected')
    await refreshPreapproval(await getPreapproval(id))
    const history = await listPayments('ana')
    expect(history.map(p => p.status)).toEqual(['failed', 'approved'])
    expect(history[1]).toMatchObject({ planTier: 'pro', amount: 76000, currency: 'COP' })
  })

  it('updates a retried charge in place when it finally goes through', async () => {
    const id = await buy('pro')
    later(31)
    await charge(id, 'rejected')
    mp.payments.at(-1)!.payment = { status: 'approved' }
    await refreshPreapproval(await getPreapproval(id))
    expect((await listPayments('ana')).map(p => p.status)).toEqual(['approved', 'approved'])
  })

  it('keeps each user to their own history', async () => {
    await buy('pro')
    expect(await listPayments('leo')).toEqual([])
  })
})

describe('daily reconciliation', () => {
  it('picks up a renewal whose webhook never arrived', async () => {
    const id = await buy('pro')
    later(31)
    // Mercado Pago collects the renewal but the notification is lost
    mp.payments.push({
      id: mp.payments.length + 1,
      preapproval_id: id,
      status: 'processed',
      payment: { status: 'approved' },
      transaction_amount: 76000,
      debit_date: new Date().toISOString(),
    })
    later(11)
    expect(await getEffectivePlanTier('ana')).toBe('free')
    expect(await reconcileSubscriptions()).toEqual({ checked: 1, failed: 0 })
    expect(await getEffectivePlanTier('ana')).toBe('pro')
    expect((await listPayments('ana')).length).toBe(2)
  })

  it('leaves subscriptions that are paid up well ahead alone', async () => {
    await buy('pro')
    expect(await reconcileSubscriptions()).toEqual({ checked: 0, failed: 0 })
  })
})
