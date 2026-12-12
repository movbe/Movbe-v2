import type { VerifiedFirebaseUser } from '@/lib/auth/verifyFirebaseToken'
import { stopAllCharges } from '@/lib/billing/service'
import type { ShareAssets } from '@/lib/shares/shareStore'
import { deletePreviewAsset } from '@/lib/storage/r2'
import { getSupabaseAdminClient } from '@/lib/supabase/server'

const PAGE_SIZE = 50

interface MediaRow {
  id: string
  audio_url: string | null
  assets?: ShareAssets | null
}

async function deleteMedia(rows: MediaRow[]): Promise<void> {
  const urls = rows.flatMap(row => [row.audio_url, ...Object.values(row.assets ?? {})])
  await Promise.all(urls.filter((u): u is string => Boolean(u)).map(deletePreviewAsset))
}

function check(error: { message: string } | null): void {
  if (error) throw new Error(`Account deletion query failed: ${error.message}`)
}

/**
 * Deletes what the server holds about a user: subscriptions (cancelled in Mercado Pago
 * first), voice notes and previews in storage, shares, team and profile.
 *
 * Files go before the rows that point at them, so a failed run can simply be repeated.
 */
export async function deleteAccountData(user: VerifiedFirebaseUser): Promise<void> {
  const db = getSupabaseAdminClient()
  if (!db) return // Local dev without Supabase

  // Never delete the billing rows while something could still charge this person
  await stopAllCharges(user.uid)

  for (;;) {
    const { data: shares, error } = await db
      .from('shares')
      .select('id, audio_url, assets')
      .eq('sharer_id', user.uid)
      .limit(PAGE_SIZE)
    check(error)
    if (!shares?.length) break
    const ids = shares.map(s => s.id as string)
    const variants = await db
      .from('share_variants')
      .select('id, audio_url, assets')
      .in('share_id', ids)
      .limit(1000)
    check(variants.error)
    await deleteMedia([...(shares as MediaRow[]), ...((variants.data ?? []) as MediaRow[])])
    // Variants and events go with their share; re-shares by other people stay
    check((await db.from('shares').delete().in('id', ids)).error)
  }

  for (;;) {
    const { data: templates, error } = await db
      .from('audio_templates')
      .select('id, audio_url')
      .eq('user_id', user.uid)
      .limit(PAGE_SIZE)
    check(error)
    if (!templates?.length) break
    await deleteMedia(templates as MediaRow[])
    const ids = templates.map(t => t.id as string)
    check((await db.from('audio_templates').delete().in('id', ids)).error)
  }

  // Only for a verified address: anyone can sign up with someone else's
  if (user.email && user.emailVerified) {
    check((await db.from('waitlist').delete().eq('email', user.email.toLowerCase())).error)
  }
  // Team, memberships, invites and subscription rows are removed with the profile
  check((await db.from('profiles').delete().eq('id', user.uid)).error)
}
