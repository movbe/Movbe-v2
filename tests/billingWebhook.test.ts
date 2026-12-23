import crypto from 'crypto'

import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { refresh, apply, getPreapproval, getAuthorizedPayment } = vi.hoisted(() => ({
  refresh: vi.fn(),
  apply: vi.fn(),
  getPreapproval: vi.fn(),
  getAuthorizedPayment: vi.fn(),
}))

vi.mock('@/lib/billing/service', () => ({
  refreshPreapproval: (...args: unknown[]) => refresh(...args),
  applyPreapproval: (...args: unknown[]) => apply(...args),
}))
vi.mock('@/lib/billing/mercadopago', async () => {
  const actual = await vi.importActual<typeof import('@/lib/billing/mercadopago')>(
    '@/lib/billing/mercadopago'
  )
  return {
    ...actual,
    getPreapproval: (...args: unknown[]) => getPreapproval(...args),
    getAuthorizedPayment: (...args: unknown[]) => getAuthorizedPayment(...args),
  }
})
vi.mock('@/lib/utils/apiRateLimit', () => ({
  checkRateLimit: async () => ({ allowed: true }),
  getClientIp: () => '1.2.3.4',
  RATE_LIMITS: { billingWebhookIp: {} },
}))

import { verifyWebhookSignature } from '@/lib/billing/mercadopago'
import { POST } from '@/app/api/v1/billing/webhook/route'

const SECRET = 'test-webhook-secret'

function sign(dataId: string, requestId: string, ts = '1765360000') {
  const v1 = crypto
    .createHmac('sha256', SECRET)
    .update(`id:${dataId};request-id:${requestId};ts:${ts};`)
    .digest('hex')
  return `ts=${ts},v1=${v1}`
}

function webhook(body: object, query: string, headers: Record<string, string> = {}) {
  return new NextRequest(`https://movbe.test/api/v1/billing/webhook?${query}`, {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json', ...headers },
  })
}

describe('verifyWebhookSignature', () => {
  it('accepts Mercado Pago signatures and rejects tampered ones', () => {
    const header = sign('abc123', 'req-1')
    const base = { signatureHeader: header, requestId: 'req-1', dataId: 'ABC123', secret: SECRET }
    expect(verifyWebhookSignature(base)).toBe(true)
    expect(verifyWebhookSignature({ ...base, dataId: 'other' })).toBe(false)
    expect(verifyWebhookSignature({ ...base, secret: 'wrong' })).toBe(false)
    expect(verifyWebhookSignature({ ...base, signatureHeader: 'ts=1,v1=zz' })).toBe(false)
    expect(verifyWebhookSignature({ ...base, signatureHeader: null })).toBe(false)
  })
})

describe('POST /api/v1/billing/webhook', () => {
  beforeEach(() => {
    vi.stubEnv('MP_WEBHOOK_SECRET', SECRET)
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    refresh.mockReset()
    apply.mockReset()
    getPreapproval.mockReset()
    getAuthorizedPayment.mockReset()
  })

  it('rejects notifications without a valid signature', async () => {
    const res = await POST(
      webhook({ type: 'subscription_preapproval', data: { id: 'pre1' } }, 'data.id=pre1', {
        'x-signature': 'ts=1,v1=deadbeef',
        'x-request-id': 'r',
      })
    )
    expect(res.status).toBe(401)
    expect(refresh).not.toHaveBeenCalled()
    expect(apply).not.toHaveBeenCalled()
  })

  it('re-reads the subscription from Mercado Pago and syncs it', async () => {
    getPreapproval.mockResolvedValue({ id: 'pre1', status: 'authorized' })
    const res = await POST(
      webhook(
        { type: 'subscription_preapproval', data: { id: 'pre1' } },
        'data.id=pre1&type=subscription_preapproval',
        {
          'x-signature': sign('pre1', 'r1'),
          'x-request-id': 'r1',
        }
      )
    )
    expect(res.status).toBe(200)
    expect(getPreapproval).toHaveBeenCalledWith('pre1')
    expect(refresh).toHaveBeenCalledWith({ id: 'pre1', status: 'authorized' })
  })

  it.each([
    ['approved', { paidAt: '2026-01-10T10:00:00.000Z', amount: 76000 }],
    ['rejected', null],
  ])('records a processed charge only when it was %s', async (status, expected) => {
    getAuthorizedPayment.mockResolvedValue({
      id: 77,
      preapproval_id: 'pre9',
      status: 'processed',
      payment: { status },
      transaction_amount: 76000,
      debit_date: '2026-01-10T10:00:00Z',
    })
    getPreapproval.mockResolvedValue({ id: 'pre9', status: 'authorized' })
    const res = await POST(
      webhook({ type: 'subscription_authorized_payment', data: { id: '77' } }, 'data.id=77', {
        'x-signature': sign('77', 'r2'),
        'x-request-id': 'r2',
      })
    )
    expect(res.status).toBe(200)
    // The charge goes to the history either way; only an approved one grants access
    expect(apply).toHaveBeenCalledWith({ id: 'pre9', status: 'authorized' }, expected, [
      expect.objectContaining({ id: 77, payment: { status } }),
    ])
  })

  it('ignores unrelated notification types', async () => {
    const res = await POST(
      webhook({ type: 'payment', data: { id: '5' } }, 'data.id=5', {
        'x-signature': sign('5', 'r3'),
        'x-request-id': 'r3',
      })
    )
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ ignored: 'payment' })
    expect(refresh).not.toHaveBeenCalled()
    expect(apply).not.toHaveBeenCalled()
  })

  it('returns 500 so Mercado Pago retries when processing fails', async () => {
    getPreapproval.mockRejectedValue(new Error('MP down'))
    const res = await POST(
      webhook({ type: 'subscription_preapproval', data: { id: 'pre2' } }, 'data.id=pre2', {
        'x-signature': sign('pre2', 'r4'),
        'x-request-id': 'r4',
      })
    )
    expect(res.status).toBe(500)
  })
})
