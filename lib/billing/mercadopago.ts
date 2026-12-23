import crypto from 'crypto'

/**
 * Minimal Mercado Pago client for subscriptions without an associated plan ("preapproval"):
 * each checkout creates a preapproval with its own monthly amount, so Business seats and
 * plan changes only need an amount update.
 *
 * Env: MP_ACCESS_TOKEN (server secret), MP_WEBHOOK_SECRET (webhook signature key).
 */

const API = 'https://api.mercadopago.com'

export function isMercadoPagoConfigured(): boolean {
  return Boolean(process.env.MP_ACCESS_TOKEN?.trim())
}

async function mpFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = process.env.MP_ACCESS_TOKEN?.trim()
  if (!token) throw new Error('MP_ACCESS_TOKEN is not configured')
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init.headers as Record<string, string> | undefined),
    },
    signal: AbortSignal.timeout(15_000),
  })
  const text = await res.text()
  let body: unknown = null
  try {
    body = text ? JSON.parse(text) : null
  } catch {
    body = text
  }
  if (!res.ok) {
    const message =
      (body as { message?: string } | null)?.message ||
      `Mercado Pago request failed (${res.status})`
    throw new MercadoPagoError(message, res.status)
  }
  return body as T
}

export class MercadoPagoError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message)
    this.name = 'MercadoPagoError'
  }
}

export type PreapprovalStatus = 'pending' | 'authorized' | 'paused' | 'cancelled'

export interface Preapproval {
  id: string
  status: PreapprovalStatus
  external_reference?: string | null
  init_point?: string
  next_payment_date?: string | null
  auto_recurring?: { transaction_amount?: number; currency_id?: string }
}

export function createPreapproval(params: {
  reason: string
  externalReference: string
  payerEmail: string
  amount: number
  currency: string
  backUrl: string
}): Promise<Preapproval> {
  return mpFetch<Preapproval>('/preapproval', {
    method: 'POST',
    body: JSON.stringify({
      reason: params.reason,
      external_reference: params.externalReference,
      payer_email: params.payerEmail,
      back_url: params.backUrl,
      status: 'pending',
      auto_recurring: {
        frequency: 1,
        frequency_type: 'months',
        transaction_amount: params.amount,
        currency_id: params.currency,
      },
    }),
  })
}

export function getPreapproval(id: string): Promise<Preapproval> {
  return mpFetch<Preapproval>(`/preapproval/${encodeURIComponent(id)}`)
}

export function updatePreapproval(
  id: string,
  changes: {
    status?: 'cancelled' | 'paused' | 'authorized'
    amount?: number
    currency?: string
    reason?: string
  }
): Promise<Preapproval> {
  return mpFetch<Preapproval>(`/preapproval/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify({
      ...(changes.status ? { status: changes.status } : {}),
      ...(changes.reason ? { reason: changes.reason } : {}),
      ...(changes.amount !== undefined
        ? {
            auto_recurring: {
              transaction_amount: changes.amount,
              ...(changes.currency ? { currency_id: changes.currency } : {}),
            },
          }
        : {}),
    }),
  })
}

/** A recurring charge of a subscription; points back to its preapproval. */
export interface AuthorizedPayment {
  id: number | string
  preapproval_id?: string
  /** 'processed' also covers charges that failed every retry: check payment.status instead */
  status?: string
  payment?: { id?: number | string; status?: string }
  transaction_amount?: number | string
  debit_date?: string
  date_created?: string
}

export function getAuthorizedPayment(id: string): Promise<AuthorizedPayment> {
  return mpFetch(`/authorized_payments/${encodeURIComponent(id)}`)
}

export interface ApprovedPayment {
  paidAt: string
  amount: number | null
}

/** The payment's date and amount if the money was really collected, else null. */
export function toApprovedPayment(p: AuthorizedPayment): ApprovedPayment | null {
  if (p.payment?.status !== 'approved') return null
  const date = Date.parse(p.debit_date ?? p.date_created ?? '')
  if (Number.isNaN(date)) return null
  const amount = Number(p.transaction_amount)
  return {
    paidAt: new Date(Math.min(date, Date.now())).toISOString(),
    amount: Number.isFinite(amount) && amount > 0 ? amount : null,
  }
}

export type ChargeStatus = 'approved' | 'pending' | 'failed' | 'refunded'

/** A charge attempt as shown in the payment history, whatever its outcome. */
export interface Charge {
  providerPaymentId: string
  status: ChargeStatus
  amount: number | null
  chargedAt: string
}

const FAILED = ['rejected', 'cancelled']
const REFUNDED = ['refunded', 'charged_back']

/** Null for a charge Mercado Pago has only scheduled, which has not been attempted yet. */
export function toCharge(p: AuthorizedPayment): Charge | null {
  const paymentStatus = p.payment?.status
  if (!paymentStatus && (p.status === 'scheduled' || !p.status)) return null
  const date = Date.parse(p.debit_date ?? p.date_created ?? '')
  if (Number.isNaN(date) || p.id === undefined || p.id === null) return null
  const amount = Number(p.transaction_amount)
  return {
    providerPaymentId: String(p.id),
    status:
      paymentStatus === 'approved'
        ? 'approved'
        : FAILED.includes(paymentStatus ?? '')
          ? 'failed'
          : REFUNDED.includes(paymentStatus ?? '')
            ? 'refunded'
            : 'pending',
    amount: Number.isFinite(amount) && amount > 0 ? amount : null,
    chargedAt: new Date(Math.min(date, Date.now())).toISOString(),
  }
}

/** Every charge of a subscription Mercado Pago reports, attempted or scheduled. */
export async function listAuthorizedPayments(preapprovalId: string): Promise<AuthorizedPayment[]> {
  const body = await mpFetch<{ results?: AuthorizedPayment[] }>(
    `/authorized_payments/search?preapproval_id=${encodeURIComponent(preapprovalId)}`
  )
  // Never credit another subscription's payment if the filter were ignored
  return (body?.results ?? []).filter(item => item.preapproval_id === preapprovalId)
}

/** The most recent collected payment among these, or null. */
export function latestApprovedPayment(items: AuthorizedPayment[]): ApprovedPayment | null {
  let latest: ApprovedPayment | null = null
  for (const item of items) {
    const payment = toApprovedPayment(item)
    if (payment && (!latest || payment.paidAt > latest.paidAt)) latest = payment
  }
  return latest
}

/**
 * Verifies the `x-signature` header Mercado Pago sends with webhook notifications:
 * HMAC-SHA256(secret, "id:<data.id>;request-id:<x-request-id>;ts:<ts>;") must equal v1.
 * Parts whose value is missing are left out of the manifest, as Mercado Pago specifies.
 */
export function verifyWebhookSignature(params: {
  signatureHeader: string | null
  requestId: string | null
  dataId: string | null
  secret: string
}): boolean {
  if (!params.signatureHeader) return false
  const parts = Object.fromEntries(
    params.signatureHeader.split(',').map(part => {
      const [k, ...v] = part.split('=')
      return [k.trim(), v.join('=').trim()]
    })
  ) as { ts?: string; v1?: string }
  if (!parts.ts || !parts.v1) return false

  const dataId = params.dataId
    ? /^[a-z0-9]+$/i.test(params.dataId)
      ? params.dataId.toLowerCase()
      : params.dataId
    : null
  let manifest = ''
  if (dataId) manifest += `id:${dataId};`
  if (params.requestId) manifest += `request-id:${params.requestId};`
  manifest += `ts:${parts.ts};`

  const expected = crypto.createHmac('sha256', params.secret).update(manifest).digest('hex')
  const given = Buffer.from(parts.v1, 'hex')
  const wanted = Buffer.from(expected, 'hex')
  return given.length === wanted.length && crypto.timingSafeEqual(given, wanted)
}
