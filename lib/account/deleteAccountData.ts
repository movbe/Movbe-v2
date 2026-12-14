import type { VerifiedUser } from '@/lib/auth/requestUser'
import { stopAllCharges } from '@/lib/billing/service'
import type { ShareAssets } from '@/lib/shares/shareStore'
import { deletePreviewAsset } from '@/lib/storage/r2'
import { deleteUserUploads } from '@/lib/storage/uploads'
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
 * Deletes a user for good: subscriptions (cancelled in Mercado Pago first), voice notes,
 * videos and images in storage, shares, team, profile and finally the sign-in itself.
 *
 * Files go before the rows that point at them and the sign-in goes last, so after a failure
 * the user can still sign in and simply try again.
 */
export async function deleteAccountData(user: VerifiedUser): Promise<void> {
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
  await deleteUserUploads(user.uid)

  // Videos, comments, likes, followers, team, invites and plan rows go with the profile
  check((await db.from('profiles').delete().eq('id', user.uid)).error)
  check((await db.auth.admin.deleteUser(user.uid)).error)
}
