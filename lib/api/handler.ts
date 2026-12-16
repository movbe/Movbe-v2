import { NextRequest, NextResponse } from 'next/server'

import { getRequestUser, type VerifiedUser } from '@/lib/auth/requestUser'
import { DEFAULT_LOCALE } from '@/lib/i18n/config'
import { getServerT } from '@/lib/i18n/server'
import { checkRateLimit, rateLimitHeaders, type RateLimitRule } from '@/lib/utils/apiRateLimit'

/** An error whose message is meant for the user. */
export class ApiError extends Error {
  /** Translation key; when set, the response carries it in the visitor's language. */
  key?: string
  params?: Record<string, unknown>

  constructor(
    message: string,
    public status = 400
  ) {
    super(message)
    this.name = 'ApiError'
  }

  /** An error from a translation key. Its message is the Spanish text (for logs and tests). */
  static of(key: string, status = 400, params?: Record<string, unknown>): ApiError {
    const error = new ApiError(getServerT(DEFAULT_LOCALE)(key, params), status)
    error.key = key
    error.params = params
    return error
  }
}

export async function handleErrors(run: () => Promise<NextResponse>): Promise<NextResponse> {
  try {
    return await run()
  } catch (err) {
    if (err instanceof ApiError) {
      const message = err.key ? getServerT()(err.key, err.params) : err.message
      return NextResponse.json({ error: message }, { status: err.status })
    }
    // eslint-disable-next-line no-console
    console.error('[movbe] API error:', err)
    return NextResponse.json({ error: getServerT()('account.api.requestFailed') }, { status: 500 })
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
    if (!user) throw ApiError.of('account.api.signInRequired', 401)
    if (rule) {
      const rl = await checkRateLimit(rule, user.uid)
      if (!rl.allowed) {
        return NextResponse.json(
          { error: getServerT()('account.api.tooManyRequests') },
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
  if (!isUuid(value)) throw ApiError.of('account.api.notFound', 404)
  return value
}
