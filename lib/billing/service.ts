import {
  createPreapproval,
  getPreapproval,
  latestApprovedPayment,
  listAuthorizedPayments,
  MercadoPagoError,
  toCharge,
  updatePreapproval,
  type ApprovedPayment,
  type AuthorizedPayment,
  type Charge,
  type Preapproval,
} from '@/lib/billing/mercadopago'
import {
  chargeAmount,
  getChargeConfig,
  monthlyUsd,
  normalizeSeats,
  type PaidPlanTier,
} from '@/lib/billing/plans'
import {
  assertTeamFits,
  attachProviderSubscription,
  BillingError,
  createPendingSubscription,
  describePlan,
  ensureTeamForOwner,
  hasAccess,
  listLiveSubscriptions,
  listSubscriptionsToReconcile,
  recordCharges,
  recordPayment,
  schedulePlanChange,
  selectCurrentSubscription,
  setSubscriptionTeam,
  syncSubscriptionFromPreapproval,
  type SubscriptionRecord,
} from '@/lib/billing/store'

/**
 * Subscription rules that need both our database and Mercado Pago:
 *   - Only a confirmed payment grants (or extends) access.
 *   - Upgrades are a new checkout; the old subscription is cancelled once the new one is paid.
 *   - Downgrades are scheduled and apply with the next payment.
 */

/** How long a first payment may take to confirm before a new checkout can replace it. */
const FIRST_PAYMENT_WAIT_MS = 24 * 3600 * 1000

/** Cancels in Mercado Pago (fine if it already was) and applies the result to our row. */
async function cancelSubscription(sub: SubscriptionRecord): Promise<SubscriptionRecord> {
  if (!sub.providerSubscriptionId) return sub
  let pre: Preapproval
  try {
    pre = await updatePreapproval(sub.providerSubscriptionId, { status: 'cancelled' })
  } catch (err) {
    if (!(err instanceof MercadoPagoError)) throw err
    pre = await getPreapproval(sub.providerSubscriptionId)
    if (pre.status !== 'cancelled') throw err
  }
  const synced = await syncSubscriptionFromPreapproval({
    ...pre,
    id: sub.providerSubscriptionId,
    status: 'cancelled',
  })
  return synced ?? sub
}

/**
 * Applies Mercado Pago's view of a subscription plus, when there is one, a confirmed payment.
 * `charges` are saved to the payment history, failed ones included.
 * Safe to repeat: webhooks are retried and can arrive out of order.
 */
export async function applyPreapproval(
  pre: Preapproval,
  payment: ApprovedPayment | null = null,
  charges: AuthorizedPayment[] = []
): Promise<SubscriptionRecord | null> {
  const synced = await syncSubscriptionFromPreapproval(pre)
  if (!synced) return null
  const sub = payment ? await recordPayment(synced, payment) : synced
  const history = charges.map(toCharge).filter((c): c is Charge => c !== null)
  if (history.length) await recordCharges(sub, history)
  if (sub.status !== 'authorized' || !hasAccess(sub)) return sub

  // One paid subscription per user: the newest paid one wins, so nobody is billed twice
  const others = (await listLiveSubscriptions(sub.userId)).filter(s => s.id !== sub.id)
  const isNewer = (s: SubscriptionRecord) => Date.parse(s.createdAt) > Date.parse(sub.createdAt)
  if (others.some(s => isNewer(s) && s.status === 'authorized' && hasAccess(s))) {
    return cancelSubscription(sub)
  }

  let teamId = sub.teamId
  if (sub.planTier === 'business') {
    teamId = await ensureTeamForOwner(sub.userId, sub.seats)
    if (teamId !== sub.teamId) await setSubscriptionTeam(sub.id, teamId)
  }
  for (const other of others) {
    if (!isNewer(other)) await cancelSubscription(other)
  }
  return { ...sub, teamId }
}

/** Applies a subscription together with its latest collected payment. */
export async function refreshPreapproval(pre: Preapproval): Promise<SubscriptionRecord | null> {
  const charges = pre.status === 'pending' ? [] : await listAuthorizedPayments(pre.id)
  return applyPreapproval(pre, latestApprovedPayment(charges), charges)
}

export interface ReconcileResult {
  checked: number
  failed: number
}

/**
 * Daily safety net for missed webhooks: re-reads every subscription whose renewal is due,
 * so a renewal Mercado Pago collected is never lost just because its notification was.
 */
export async function reconcileSubscriptions(
  options: { deadline?: number } = {}
): Promise<ReconcileResult> {
  const result: ReconcileResult = { checked: 0, failed: 0 }
  for (const sub of await listSubscriptionsToReconcile()) {
    if (options.deadline && Date.now() > options.deadline) break
    result.checked++
    try {
      await refreshPreapproval(await getPreapproval(sub.providerSubscriptionId!))
    } catch (err) {
      result.failed++
      // eslint-disable-next-line no-console
      console.error('[movbe] Could not reconcile subscription', sub.id, err)
    }
  }
  return result
}

/** Picks up payments whose webhook was missed. Provider errors don't break the billing page. */
export async function refreshUnconfirmedSubscriptions(userId: string): Promise<void> {
  for (const sub of await listLiveSubscriptions(userId)) {
    const paidUp = sub.accessUntil && Date.parse(sub.accessUntil) > Date.now()
    if (paidUp || !sub.providerSubscriptionId) continue
    try {
      await refreshPreapproval(await getPreapproval(sub.providerSubscriptionId))
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error('[movbe] Could not refresh subscription:', err)
    }
  }
}

/** Closes earlier unpaid checkouts in Mercado Pago, so an old payment link can't be paid too. */
async function closeUnpaidCheckouts(userId: string): Promise<void> {
  for (const sub of await listLiveSubscriptions(userId)) {
    if (!sub.providerSubscriptionId || sub.accessUntil || sub.status === 'paused') continue
    let pre: Preapproval
    try {
      pre = await getPreapproval(sub.providerSubscriptionId)
    } catch (err) {
      if (err instanceof MercadoPagoError && err.status === 404) continue
      throw err
    }
    const fresh = await refreshPreapproval(pre)
    if (!fresh || fresh.status === 'cancelled' || fresh.accessUntil) continue
    const age = Date.now() - Date.parse(fresh.createdAt)
    if (fresh.status === 'authorized' && age < FIRST_PAYMENT_WAIT_MS) {
      throw new BillingError('billing.errors.previousPaymentConfirming', 409)
    }
    await cancelSubscription(fresh)
  }
}

export interface CheckoutRequest {
  userId: string
  payerEmail: string
  plan: PaidPlanTier
  seats: number
  backUrl: string
}

export interface CheckoutStarted {
  checkoutUrl: string
  subscriptionId: string
}

/** Creates the Mercado Pago checkout for a new subscription or an upgrade. */
export async function startCheckout(req: CheckoutRequest): Promise<CheckoutStarted> {
  await closeUnpaidCheckouts(req.userId)
  const current = selectCurrentSubscription(await listLiveSubscriptions(req.userId))
  if (
    current?.status === 'authorized' &&
    monthlyUsd(req.plan, req.seats) <= monthlyUsd(current.planTier, current.seats)
  ) {
    throw new BillingError('billing.errors.alreadyActive', 409)
  }
  // The team itself is only created once the payment is confirmed
  if (req.plan === 'business') await assertTeamFits(req.userId, req.seats)

  const config = getChargeConfig()
  const amount = chargeAmount(req.plan, req.seats, config)
  const pending = await createPendingSubscription({
    userId: req.userId,
    planTier: req.plan,
    seats: req.seats,
    amount,
    currency: config.currency,
  })
  const pre = await createPreapproval({
    reason: describePlan(req.plan, req.seats),
    externalReference: pending.id,
    payerEmail: req.payerEmail,
    amount,
    currency: config.currency,
    backUrl: req.backUrl,
  })
  await attachProviderSubscription(pending.id, pre.id)
  if (!pre.init_point) throw new BillingError('billing.errors.noCheckoutLink', 502)
  return { checkoutUrl: pre.init_point, subscriptionId: pending.id }
}

export interface ChangeScheduled {
  ok: true
  amount: number
  /** When the new plan starts; null when a scheduled change was undone */
  effectiveAt: string | null
}

/** Upgrades return a checkout URL; downgrades (or undoing one) are scheduled. */
export async function changePlan(req: CheckoutRequest): Promise<CheckoutStarted | ChangeScheduled> {
  const current = selectCurrentSubscription(await listLiveSubscriptions(req.userId))
  if (!current?.providerSubscriptionId || current.status !== 'authorized') {
    throw new BillingError('billing.errors.noPlanToChange', 404)
  }
  if (!hasAccess(current)) {
    throw new BillingError('billing.errors.paymentConfirming', 409)
  }
  if (monthlyUsd(req.plan, req.seats) > monthlyUsd(current.planTier, current.seats)) {
    return startCheckout(req)
  }
  if (req.plan === 'business') await assertTeamFits(req.userId, req.seats)

  const same = req.plan === current.planTier && req.seats === current.seats
  const previous = current.nextPlanTier
    ? {
        planTier: current.nextPlanTier,
        seats: normalizeSeats(current.nextPlanTier, current.nextSeats) ?? 1,
      }
    : null
  const amount = chargeAmount(req.plan, req.seats, {
    ...getChargeConfig(),
    currency: current.currency,
  })

  // Saved first: if we failed after Mercado Pago, the user would keep a plan at the lower price
  await schedulePlanChange(current.id, same ? null : { planTier: req.plan, seats: req.seats })
  let pre: Preapproval
  try {
    pre = await updatePreapproval(current.providerSubscriptionId, {
      amount,
      currency: current.currency,
      reason: describePlan(req.plan, req.seats),
    })
  } catch (err) {
    // Only undo when Mercado Pago refused; after a timeout the change may have been applied
    if (err instanceof MercadoPagoError) await schedulePlanChange(current.id, previous)
    throw err
  }
  await syncSubscriptionFromPreapproval({
    ...pre,
    id: current.providerSubscriptionId,
    status: pre.status ?? current.status,
    auto_recurring: { ...pre.auto_recurring, transaction_amount: amount },
  })
  return { ok: true, amount, effectiveAt: same ? null : current.nextPaymentAt }
}

/** Before deleting an account: cancels whatever could still charge the user, if anything. */
export async function stopAllCharges(userId: string): Promise<void> {
  for (const sub of await listLiveSubscriptions(userId)) await cancelSubscription(sub)
}

/** Cancels everything that could still charge the user; returns when paid access ends. */
export async function cancelAllSubscriptions(userId: string): Promise<string | null> {
  const live = (await listLiveSubscriptions(userId)).filter(s => s.providerSubscriptionId)
  if (!live.some(s => s.status !== 'pending')) {
    throw new BillingError('billing.errors.noPlanToCancel', 404)
  }
  let latest = 0
  for (const sub of live) {
    const { accessUntil } = await cancelSubscription(sub)
    if (accessUntil) latest = Math.max(latest, Date.parse(accessUntil))
  }
  return latest > Date.now() ? new Date(latest).toISOString() : null
}
