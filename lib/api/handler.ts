import { NextRequest, NextResponse } from 'next/server'

import { getRequestUser, type VerifiedUser } from '@/lib/auth/requestUser'
import { checkRateLimit, rateLimitHeaders, type RateLimitRule } from '@/lib/utils/apiRateLimit'

/** An error whose message is meant for the user. */
export class ApiError extends Error {
  constructor(
    message: string,
    public status = 400
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

export async function handleErrors(run: () => Promise<NextResponse>): Promise<NextResponse> {
  try {
    return await run()
  } catch (err) {
    if (err instanceof ApiError) {
      return NextResponse.json({ error: err.message }, { status: err.status })
    }
    // eslint-disable-next-line no-console
    console.error('[movbe] API error:', err)
    return NextResponse.json({ error: 'Error procesando la solicitud.' }, { status: 500 })
  }
}

/** Requires a signed-in user, optionally rate limited, and maps errors to responses. */
export async function withUser(
  request: NextRequest,
  handler: (user: VerifiedUser) => Promise<NextResponse>,
  rule?: RateLimitRule
): Promise<NextResponse> {
  return handleErrors(async () => {
    const user = await getRequestUser(request)
    if (!user) throw new ApiError('Inicia sesión para continuar.', 401)
    if (rule) {
      const rl = await checkRateLimit(rule, user.uid)
      if (!rl.allowed) {
        return NextResponse.json(
          { error: 'Demasiadas solicitudes. Intenta de nuevo en un momento.' },
          { status: 429, headers: rateLimitHeaders(rl) }
        )
      }
    }
    return handler(user)
  })
}

export async function readJson(request: NextRequest): Promise<Record<string, unknown>> {
  const body: unknown = await request.json().catch(() => null)
  return body && typeof body === 'object' && !Array.isArray(body)
    ? (body as Record<string, unknown>)
    : {}
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUuid(value: string): boolean {
  return UUID.test(value)
}

export function requireUuid(value: string): string {
  if (!isUuid(value)) throw new ApiError('No encontrado.', 404)
  return value
}
