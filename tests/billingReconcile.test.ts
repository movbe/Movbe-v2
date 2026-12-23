import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { reconcile } = vi.hoisted(() => ({ reconcile: vi.fn() }))
vi.mock('@/lib/billing/service', () => ({
  reconcileSubscriptions: (...args: unknown[]) => reconcile(...args),
}))

import { GET } from '@/app/api/v1/billing/reconcile/route'

const call = (auth?: string) =>
  GET(
    new NextRequest('https://movbe.test/api/v1/billing/reconcile', {
      headers: auth ? { authorization: auth } : {},
    })
  )

describe('reconcile job', () => {
  beforeEach(() => {
    reconcile.mockReset().mockResolvedValue({ checked: 2, failed: 0 })
    vi.stubEnv('MP_ACCESS_TOKEN', 'test')
    vi.stubEnv('CRON_SECRET', 's3cret')
  })
  afterEach(() => vi.unstubAllEnvs())

  it('runs only for the cron secret', async () => {
    expect((await call()).status).toBe(401)
    expect((await call('Bearer wrong')).status).toBe(401)
    expect(reconcile).not.toHaveBeenCalled()
    const res = await call('Bearer s3cret')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, checked: 2, failed: 0 })
  })

  it('stays closed when no secret is configured', async () => {
    vi.stubEnv('CRON_SECRET', '')
    expect((await call('Bearer ')).status).toBe(503)
  })
})
