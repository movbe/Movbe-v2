import { NextRequest, NextResponse } from 'next/server'

import { ApiError, readJson, withUser } from '@/lib/api/handler'
import { createUpload, isUploadKind } from '@/lib/storage/uploads'
import { RATE_LIMITS } from '@/lib/utils/apiRateLimit'

export const runtime = 'nodejs'

/** Returns a short-lived link to upload one file directly to storage. */
export async function POST(request: NextRequest) {
  return withUser(
    request,
    async user => {
      const { kind, contentType, size } = await readJson(request)
      if (!isUploadKind(kind) || typeof contentType !== 'string') {
        throw ApiError.of('account.api.invalidFile')
      }
      return NextResponse.json(await createUpload(user.uid, kind, contentType, Number(size)))
    },
    RATE_LIMITS.uploadUser
  )
}
