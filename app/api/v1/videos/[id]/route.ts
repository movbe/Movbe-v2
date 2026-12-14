import { NextRequest, NextResponse } from 'next/server'

import { handleErrors } from '@/lib/api/handler'
import { getRequestUser } from '@/lib/auth/requestUser'
import { requireVideo } from '@/lib/videos/store'

export const runtime = 'nodejs'

export async function GET(request: NextRequest, context: { params: { id: string } }) {
  return handleErrors(async () => {
    const viewer = await getRequestUser(request)
    return NextResponse.json({ video: await requireVideo(context.params.id, viewer?.uid ?? null) })
  })
}
