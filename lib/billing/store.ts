import crypto from 'crypto'

import type { SupabaseClient } from '@supabase/supabase-js'

import {
  addOneMonth,
  PLAN_INFO,
  resolveEffectiveTier,
  subscriptionGrantsAccess,
  type PaidPlanTier,
  type SubscriptionAccess,
  type SubscriptionStatus,
} from '@/lib/billing/plans'
import type { ApprovedPayment, Charge, ChargeStatus, Preapproval } from '@/lib/billing/mercadopago'
import type { PlanTier } from '@/lib/shares/quotas'
import { getSupabaseAdminClient } from '@/lib/supabase/server'

/** `message` is a translation key (billing.errors.*), translated when sent to the browser. */
export class BillingError extends Error {
  constructor(
    message: string,
    public status = 400,
    public params?: Record<string, unknown>
  ) {
    super(message)
    this.name = 'BillingError'
  }
}

function db(): SupabaseClient {
  const client = getSupabaseAdminClient()
  if (!client) throw new BillingError('billing.errors.noDatabase', 503)
  return client
}

export interface SubscriptionRecord {
  id: string
  userId: string
  providerSubscriptionId: string | null
  planTier: PaidPlanTier
  seats: number
  /** Downgrade that applies with the next payment */
  nextPlanTier: PaidPlanTier | null
  nextSeats: number | null
  status: SubscriptionStatus
  amount: number
  currency: string
  teamId: string | null
  nextPaymentAt: string | null
  /** End of the last paid period; null until the first payment is confirmed */
  accessUntil: string | null
  lastPaymentAt: string | null
  createdAt: string
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapSubscription(row: any): SubscriptionRecord {
  return {
    id: row.id,
    userId: row.user_id,
    providerSubscriptionId: row.provider_subscription_id,
    planTier: row.plan_tier,
    seats: row.seats,
    nextPlanTier: row.next_plan_tier ?? null,
    nextSeats: row.next_seats ?? null,
    status: row.status,
    amount: Number(row.amount),
    currency: row.currency,
    teamId: row.team_id,
    nextPaymentAt: row.next_payment_at,
    accessUntil: row.access_until,
    lastPaymentAt: row.last_payment_at,
    createdAt: row.created_at,
  }
}

/** Billing decisions must not mistake a failed query for "no subscription". */
function assertOk(error: { message: string } | null): void {
  if (error) throw new Error(`Billing query failed: ${error.message}`)
}

const ACCESS_COLUMNS = 'plan_tier, status, access_until'

// ---------------------------------------------------------------------------
// Effective plan
// ---------------------------------------------------------------------------

export async function getTeamIdForUser(userId: string): Promise<string | null> {
  const { data, error } = await db()
    .from('team_members')
    .select('team_id')
    .eq('user_id', userId)
    .maybeSingle()
  assertOk(error)
  return data?.team_id ?? null
}

/** Highest of: manual profile tier, own subscriptions, team Business subscription. */
export async function getEffectivePlanTier(userId: string): Promise<PlanTier> {
  const client = db()
  const [{ data: profile, error: profileError }, { data: own, error: ownError }, teamId] =
    await Promise.all([
      client.from('profiles').select('plan_tier').eq('id', userId).maybeSingle(),
      client
        .from('subscriptions')
        .select(ACCESS_COLUMNS)
        .eq('user_id', userId)
        .in('status', ['authorized', 'paused', 'cancelled']),
      getTeamIdForUser(userId),
    ])

  assertOk(profileError ?? ownError)

  let teamSubs: SubscriptionAccess[] = []
  if (teamId) {
    const { data, error } = await client
      .from('subscriptions')
      .select(ACCESS_COLUMNS)
      .eq('team_id', teamId)
      .in('status', ['authorized', 'paused', 'cancelled'])
    assertOk(error)
    teamSubs = (data as SubscriptionAccess[]) ?? []
  }

  return resolveEffectiveTier({
    profileTier: (profile?.plan_tier as PlanTier) ?? 'free',
    ownSubscriptions: (own as SubscriptionAccess[]) ?? [],
    teamSubscriptions: teamSubs,
  })
}

// ---------------------------------------------------------------------------
// Subscriptions
// ---------------------------------------------------------------------------

export function hasAccess(sub: SubscriptionRecord): boolean {
  return subscriptionGrantsAccess({
    plan_tier: sub.planTier,
    status: sub.status,
    access_until: sub.accessUntil,
  })
}

/** Subscriptions Mercado Pago could still charge (or that await checkout), newest first. */
export async function listLiveSubscriptions(userId: string): Promise<SubscriptionRecord[]> {
  const { data, error } = await db()
    .from('subscriptions')
    .select('*')
    .eq('user_id', userId)
    .in('status', ['pending', 'authorized', 'paused'])
    .order('created_at', { ascending: false })
  assertOk(error)
  return (data ?? []).map(mapSubscription)
}

/** The one to show and change: active and paid first, then active, then paused. */
export function selectCurrentSubscription(live: SubscriptionRecord[]): SubscriptionRecord | null {
  return (
    live.find(s => s.status === 'authorized' && hasAccess(s)) ??
    live.find(s => s.status === 'authorized') ??
    live.find(s => s.status === 'paused') ??
    null
  )
}

/** The user's current subscription: active, paused, or cancelled-but-still-paid. */
export async function getCurrentSubscription(userId: string): Promise<SubscriptionRecord | null> {
  const current = selectCurrentSubscription(await listLiveSubscriptions(userId))
  if (current) return current
  const { data, error } = await db()
    .from('subscriptions')
    .select('*')
    .eq('user_id', userId)
    .eq('status', 'cancelled')
    .gt('access_until', new Date().toISOString())
    .order('access_until', { ascending: false })
    .limit(1)
  assertOk(error)
  return data?.length ? mapSubscription(data[0]) : null
}

export async function getSubscriptionById(id: string): Promise<SubscriptionRecord | null> {
  const { data, error } = await db().from('subscriptions').select('*').eq('id', id).maybeSingle()
  assertOk(error)
  return data ? mapSubscription(data) : null
}

export async function createPendingSubscription(params: {
  userId: string
  planTier: PaidPlanTier
  seats: number
  amount: number
  currency: string
}): Promise<SubscriptionRecord> {
  const client = db()
  // Earlier checkouts were already closed in Mercado Pago (see startCheckout)
  await client
    .from('subscriptions')
    .update({ status: 'cancelled', updated_at: new Date().toISOString() })
    .eq('user_id', params.userId)
    .eq('status', 'pending')

  const { data, error } = await client
    .from('subscriptions')
    .insert({
      user_id: params.userId,
      plan_tier: params.planTier,
      seats: params.seats,
      amount: params.amount,
      currency: params.currency,
      status: 'pending',
    })
    .select('*')
    .single()
  if (error || !data) throw new Error(`subscriptions insert failed: ${error?.message}`)
  return mapSubscription(data)
}

export async function attachProviderSubscription(id: string, providerId: string): Promise<void> {
  const { error } = await db()
    .from('subscriptions')
    .update({ provider_subscription_id: providerId, updated_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw new Error(`subscriptions update failed: ${error.message}`)
}

async function updateSubscription(
  id: string,
  changes: Record<string, unknown>
): Promise<SubscriptionRecord> {
  const { data, error } = await db()
    .from('subscriptions')
    .update({ ...changes, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('*')
    .single()
  if (error || !data) throw new Error(`subscriptions update failed: ${error?.message}`)
  return mapSubscription(data)
}

/** Sets (or with null, clears) the downgrade that applies with the next payment. */
export async function schedulePlanChange(
  id: string,
  next: { planTier: PaidPlanTier; seats: number } | null
): Promise<void> {
  await updateSubscription(id, {
    next_plan_tier: next?.planTier ?? null,
    next_seats: next?.seats ?? null,
  })
}

export async function setSubscriptionTeam(id: string, teamId: string): Promise<void> {
  await updateSubscription(id, { team_id: teamId })
}

/**
 * Applies Mercado Pago's status, amount and dates. Never grants access: that takes a
 * confirmed payment (recordPayment). The row is found by preapproval id or our reference.
 */
export async function syncSubscriptionFromPreapproval(
  pre: Preapproval
): Promise<SubscriptionRecord | null> {
  const { data, error } = await db()
    .from('subscriptions')
    .select('*')
    .eq('provider_subscription_id', pre.id)
    .maybeSingle()
  assertOk(error)
  let row = data ? mapSubscription(data) : null
  if (!row && pre.external_reference && /^[0-9a-f-]{36}$/i.test(pre.external_reference)) {
    row = await getSubscriptionById(pre.external_reference)
  }
  if (!row) return null

  return updateSubscription(row.id, {
    provider_subscription_id: pre.id,
    status: pre.status,
    next_payment_at: pre.next_payment_date ?? row.nextPaymentAt,
    amount: pre.auto_recurring?.transaction_amount ?? row.amount,
  })
}

/**
 * Extends access by one month from a confirmed payment and applies a scheduled downgrade.
 * Repeated or older payments change nothing.
 */
export async function recordPayment(
  sub: SubscriptionRecord,
  payment: ApprovedPayment
): Promise<SubscriptionRecord> {
  if (sub.lastPaymentAt && Date.parse(payment.paidAt) <= Date.parse(sub.lastPaymentAt)) return sub
  const paidUntil = addOneMonth(payment.paidAt)
  const extendsAccess = !sub.accessUntil || Date.parse(paidUntil) > Date.parse(sub.accessUntil)
  // A charge still made at the old price pays for the old plan
  const atNewPrice = payment.amount === null || payment.amount <= sub.amount
  return updateSubscription(sub.id, {
    last_payment_at: payment.paidAt,
    access_until: extendsAccess ? paidUntil : sub.accessUntil,
    ...(sub.nextPlanTier && atNewPrice
      ? {
          plan_tier: sub.nextPlanTier,
          seats: sub.nextSeats ?? 1,
          next_plan_tier: null,
          next_seats: null,
        }
      : {}),
  })
}

// ---------------------------------------------------------------------------
// Payment history
// ---------------------------------------------------------------------------

export interface PaymentRecord {
  id: string
  subscriptionId: string | null
  status: ChargeStatus
  amount: number | null
  currency: string
  planTier: PaidPlanTier | null
  seats: number | null
  chargedAt: string
}

/**
 * Saves charge attempts for the history. Safe to repeat: a retried charge updates its row.
 * The plan stays the one first recorded, so a later plan change doesn't rewrite the past.
 */
export async function recordCharges(sub: SubscriptionRecord, charges: Charge[]): Promise<void> {
  const client = db()
  for (const charge of charges) {
    const { data: existing, error: findError } = await client
      .from('payments')
      .select('id, user_id')
      .eq('provider_payment_id', charge.providerPaymentId)
      .maybeSingle()
    assertOk(findError)
    const now = new Date().toISOString()
    if (existing) {
      // Never let one user's notification touch another user's record
      if (existing.user_id !== sub.userId) continue
      const { error } = await client
        .from('payments')
        .update({
          status: charge.status,
          ...(charge.amount !== null ? { amount: charge.amount } : {}),
          charged_at: charge.chargedAt,
          updated_at: now,
        })
        .eq('id', existing.id)
      assertOk(error)
      continue
    }
    const { error } = await client.from('payments').insert({
      user_id: sub.userId,
      subscription_id: sub.id,
      provider_payment_id: charge.providerPaymentId,
      status: charge.status,
      amount: charge.amount,
      currency: sub.currency,
      plan_tier: sub.planTier,
      seats: sub.seats,
      charged_at: charge.chargedAt,
    })
    // Two notifications for the same charge can race: the loser just skips
    if (error && !/duplicate|unique/i.test(error.message)) assertOk(error)
  }
}

export async function listPayments(userId: string, limit = 24): Promise<PaymentRecord[]> {
  const { data, error } = await db()
    .from('payments')
    .select('*')
    .eq('user_id', userId)
    .order('charged_at', { ascending: false })
    .limit(limit)
  assertOk(error)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (data ?? []).map((row: any) => ({
    id: row.id,
    subscriptionId: row.subscription_id,
    status: row.status,
    amount: row.amount === null ? null : Number(row.amount),
    currency: row.currency,
    planTier: row.plan_tier,
    seats: row.seats,
    chargedAt: row.charged_at,
  }))
}

/**
 * Subscriptions whose renewal is due or overdue (or never confirmed), for the daily
 * reconciliation that catches webhooks Mercado Pago never delivered.
 */
export async function listSubscriptionsToReconcile(
  now = new Date(),
  limit = 200
): Promise<SubscriptionRecord[]> {
  const soon = new Date(now.getTime() + 2 * 86_400_000).toISOString()
  const base = () =>
    db()
      .from('subscriptions')
      .select('*')
      .in('status', ['authorized', 'paused'])
      .order('updated_at', { ascending: true })
      .limit(limit)
  const [due, unpaid] = await Promise.all([
    base().lt('access_until', soon),
    base().is('access_until', null),
  ])
  assertOk(due.error ?? unpaid.error)
  return [...(due.data ?? []), ...(unpaid.data ?? [])]
    .map(mapSubscription)
    .filter(sub => sub.providerSubscriptionId)
    .slice(0, limit)
}

// ---------------------------------------------------------------------------
// Teams (Business seats)
// ---------------------------------------------------------------------------

export interface TeamMemberView {
  userId: string
  role: 'owner' | 'member'
  name: string | null
  email: string | null
  joinedAt: string
}

export interface TeamInviteView {
  id: string
  token: string
  label: string
  expiresAt: string
}

export interface TeamView {
  id: string
  ownerId: string
  name: string
  seats: number
  members: TeamMemberView[]
  /** Present only for the owner */
  invites?: TeamInviteView[]
  active: boolean
}

/**
 * Creates or resizes the owner's team after a confirmed Business payment; the owner always
 * occupies one seat. Someone who joined another team meanwhile moves to the one they paid for.
 */
export async function ensureTeamForOwner(ownerId: string, seats: number): Promise<string> {
  const client = db()
  const { data, error } = await client
    .from('teams')
    .upsert(
      { owner_id: ownerId, seats, updated_at: new Date().toISOString() },
      { onConflict: 'owner_id' }
    )
    .select('id')
    .single()
  if (error || !data) throw new Error(`teams upsert failed: ${error?.message}`)
  const { error: memberError } = await client
    .from('team_members')
    .upsert({ team_id: data.id, user_id: ownerId, role: 'owner' }, { onConflict: 'user_id' })
  if (memberError) throw new Error(`team_members upsert failed: ${memberError.message}`)
  return data.id as string
}

async function countOpenInvites(teamId: string): Promise<number> {
  const { count, error } = await db()
    .from('team_invites')
    .select('id', { count: 'exact', head: true })
    .eq('team_id', teamId)
    .is('used_by', null)
    .gt('expires_at', new Date().toISOString())
  assertOk(error)
  return count ?? 0
}

/** Before buying or resizing Business: not in someone else's team, and enough seats. */
export async function assertTeamFits(ownerId: string, seats: number): Promise<void> {
  const teamId = await getTeamIdForUser(ownerId)
  if (!teamId) return
  const { data: team, error } = await db()
    .from('teams')
    .select('owner_id')
    .eq('id', teamId)
    .maybeSingle()
  assertOk(error)
  if (team?.owner_id !== ownerId) {
    throw new BillingError('billing.errors.inOtherTeamCreate', 409)
  }
  const used = (await countTeamMembers(teamId)) + (await countOpenInvites(teamId))
  if (seats < used) {
    throw new BillingError('billing.errors.seatsInUse', 400, { count: used })
  }
}

export async function countTeamMembers(teamId: string): Promise<number> {
  const { count, error } = await db()
    .from('team_members')
    .select('user_id', { count: 'exact', head: true })
    .eq('team_id', teamId)
  assertOk(error)
  return count ?? 0
}

async function isTeamActive(teamId: string): Promise<boolean> {
  const { data } = await db()
    .from('subscriptions')
    .select(ACCESS_COLUMNS)
    .eq('team_id', teamId)
    .eq('plan_tier', 'business')
    .in('status', ['authorized', 'paused', 'cancelled'])
  return (
    resolveEffectiveTier({
      profileTier: 'free',
      ownSubscriptions: [],
      teamSubscriptions: (data as SubscriptionAccess[]) ?? [],
    }) === 'business'
  )
}

export async function getTeamView(userId: string): Promise<TeamView | null> {
  const client = db()
  const teamId = await getTeamIdForUser(userId)
  if (!teamId) return null
  const [{ data: team }, { data: members }] = await Promise.all([
    client.from('teams').select('*').eq('id', teamId).single(),
    client
      .from('team_members')
      .select('user_id, role, created_at, profiles(display_name, email)')
      .eq('team_id', teamId)
      .order('created_at', { ascending: true }),
  ])
  if (!team) return null
  const isOwner = team.owner_id === userId

  let invites: TeamInviteView[] | undefined
  if (isOwner) {
    const { data } = await client
      .from('team_invites')
      .select('id, token, label, expires_at')
      .eq('team_id', teamId)
      .is('used_by', null)
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false })
    invites = (data ?? []).map(i => ({
      id: i.id,
      token: i.token,
      label: i.label,
      expiresAt: i.expires_at,
    }))
  }

  return {
    id: team.id,
    ownerId: team.owner_id,
    name: team.name,
    seats: team.seats,
    active: await isTeamActive(teamId),
    invites,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    members: (members ?? []).map((m: any) => {
      const profile = Array.isArray(m.profiles) ? m.profiles[0] : m.profiles
      return {
        userId: m.user_id,
        role: m.role,
        name: profile?.display_name ?? null,
        // Only the owner sees teammates' emails
        email: isOwner ? (profile?.email ?? null) : null,
        joinedAt: m.created_at,
      }
    }),
  }
}

async function requireOwnedTeam(ownerId: string): Promise<{ id: string; seats: number }> {
  const { data } = await db()
    .from('teams')
    .select('id, seats')
    .eq('owner_id', ownerId)
    .maybeSingle()
  if (!data) throw new BillingError('billing.errors.noTeam', 404)
  return data as { id: string; seats: number }
}

export async function createTeamInvite(ownerId: string, label: string): Promise<TeamInviteView> {
  const team = await requireOwnedTeam(ownerId)
  if (!(await isTeamActive(team.id))) {
    throw new BillingError('billing.errors.businessInactive', 402)
  }
  const client = db()
  const [members, openInvites, live] = await Promise.all([
    countTeamMembers(team.id),
    countOpenInvites(team.id),
    listLiveSubscriptions(ownerId),
  ])
  // Seats already given up for the next period can't be handed out
  const nextSeats = live.find(s => s.nextPlanTier === 'business')?.nextSeats ?? team.seats
  if (members + openInvites >= Math.min(team.seats, nextSeats)) {
    throw new BillingError('billing.errors.noFreeSeats', 409)
  }
  const { data, error } = await client
    .from('team_invites')
    .insert({
      team_id: team.id,
      token: crypto.randomBytes(18).toString('base64url'),
      label: label.slice(0, 80),
      created_by: ownerId,
    })
    .select('id, token, label, expires_at')
    .single()
  if (error || !data) throw new Error(`team_invites insert failed: ${error?.message}`)
  return { id: data.id, token: data.token, label: data.label, expiresAt: data.expires_at }
}

export async function revokeTeamInvite(ownerId: string, inviteId: string): Promise<void> {
  const team = await requireOwnedTeam(ownerId)
  await db().from('team_invites').delete().eq('id', inviteId).eq('team_id', team.id)
}

export async function removeTeamMember(ownerId: string, memberId: string): Promise<void> {
  if (memberId === ownerId) throw new BillingError('billing.errors.cannotRemoveSelf')
  const team = await requireOwnedTeam(ownerId)
  await db().from('team_members').delete().eq('team_id', team.id).eq('user_id', memberId)
}

/** A member leaves; an owner deletes their team once its Business plan has ended. */
export async function leaveTeam(userId: string): Promise<void> {
  const client = db()
  const { data } = await client
    .from('team_members')
    .select('role')
    .eq('user_id', userId)
    .maybeSingle()
  if (!data) return
  if (data.role === 'owner') {
    const { id } = await requireOwnedTeam(userId)
    const live = await listLiveSubscriptions(userId)
    const paying = live.some(s => s.planTier === 'business' && s.status !== 'pending')
    if (paying || (await isTeamActive(id))) {
      throw new BillingError('billing.errors.cancelBeforeDelete', 409)
    }
    const { error } = await client.from('teams').delete().eq('id', id).eq('owner_id', userId)
    if (error) throw new Error(`teams delete failed: ${error.message}`)
    return
  }
  await client.from('team_members').delete().eq('user_id', userId)
}

/** Joins the team behind an invite link; the seat was reserved when the invite was made. */
export async function acceptTeamInvite(userId: string, token: string): Promise<{ teamId: string }> {
  const client = db()
  const { data: invite } = await client
    .from('team_invites')
    .select('id, team_id, used_by, expires_at')
    .eq('token', token)
    .maybeSingle()
  if (!invite || invite.used_by || Date.parse(invite.expires_at) < Date.now()) {
    throw new BillingError('billing.errors.inviteExpired', 404)
  }
  const current = await getTeamIdForUser(userId)
  if (current === invite.team_id) return { teamId: invite.team_id }
  if (current) {
    throw new BillingError('billing.errors.inOtherTeam', 409)
  }
  if (!(await isTeamActive(invite.team_id))) {
    throw new BillingError('billing.errors.teamInactive', 402)
  }

  // Claim the invite first so it can't be used twice concurrently
  const { data: claimed } = await client
    .from('team_invites')
    .update({ used_by: userId, used_at: new Date().toISOString() })
    .eq('id', invite.id)
    .is('used_by', null)
    .select('id')
  if (!claimed?.length) throw new BillingError('billing.errors.inviteUsed', 409)

  const release = () =>
    client.from('team_invites').update({ used_by: null, used_at: null }).eq('id', invite.id)
  const { data: team } = await client
    .from('teams')
    .select('seats')
    .eq('id', invite.team_id)
    .maybeSingle()
  // The team may have been resized after the invite was made
  if (!team || (await countTeamMembers(invite.team_id)) >= team.seats) {
    await release()
    throw new BillingError('billing.errors.teamFull', 409)
  }
  const { error } = await client
    .from('team_members')
    .insert({ team_id: invite.team_id, user_id: userId, role: 'member' })
  if (error) {
    await release()
    throw new Error(`team_members insert failed: ${error.message}`)
  }
  return { teamId: invite.team_id }
}

/** Subscription title shown in Mercado Pago; kept in Spanish (payments are made in Colombia). */
export function describePlan(plan: PaidPlanTier, seats: number): string {
  const info = PLAN_INFO[plan]
  return info.perSeat
    ? `Movbe ${info.name} (${seats} ${seats === 1 ? 'asiento' : 'asientos'})`
    : `Movbe ${info.name}`
}
