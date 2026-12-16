import { ApiError } from '@/lib/api/handler'
import type { VerifiedUser } from '@/lib/auth/requestUser'
import { isLocale } from '@/lib/i18n/config'
import { assertUploaded, deleteReplacedUpload } from '@/lib/storage/uploads'
import { getSupabaseAdminClient } from '@/lib/supabase/server'
import type { NotificationSettings, UserProfile } from '@/lib/types/entities/user'

/** The signed-in user's own profile and settings. Server only. */

const DEFAULT_NOTIFICATIONS: NotificationSettings = {
  email: true,
  push: true,
  newVideos: true,
  comments: true,
  likes: true,
  followers: true,
  marketing: false,
}

export interface MyAccount {
  profile: UserProfile
  notifications: NotificationSettings
}

function db() {
  const client = getSupabaseAdminClient()
  if (!client) throw ApiError.of('account.api.databaseNotConfigured', 503)
  return client
}

/** Full years since a YYYY-MM-DD date, or null if it isn't a real past date. */
export function ageFrom(dateOfBirth: unknown, now = new Date()): number | null {
  if (typeof dateOfBirth !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) return null
  const birth = new Date(`${dateOfBirth}T00:00:00Z`)
  if (Number.isNaN(birth.getTime()) || birth.toISOString().slice(0, 10) !== dateOfBirth) return null
  let age = now.getUTCFullYear() - birth.getUTCFullYear()
  const birthday = Date.UTC(now.getUTCFullYear(), birth.getUTCMonth(), birth.getUTCDate())
  if (now.getTime() < birthday) age--
  return age >= 0 && age <= 120 ? age : null
}

const text = (value: unknown, max: number): string | null =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapAccount(row: any): MyAccount {
  return {
    profile: {
      uid: row.id,
      email: row.email,
      displayName: row.display_name,
      photoURL: row.avatar_url,
      coverImageURL: row.cover_image_url,
      role: row.role,
      ageVerified: row.age_verified,
      isAdult: row.age_verified,
      dateOfBirth: row.date_of_birth,
      createdAt: row.created_at,
      locale: isLocale(row.locale) ? row.locale : null,
    },
    notifications: { ...DEFAULT_NOTIFICATIONS, ...row.notification_settings },
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function update(uid: string, changes: Record<string, unknown>): Promise<any> {
  const { data, error } = await db()
    .from('profiles')
    .update({ ...changes, updated_at: new Date().toISOString() })
    .eq('id', uid)
    .select('*')
    .single()
  if (error || !data) throw new Error(`profiles update failed: ${error?.message}`)
  return data
}

/** Loads the profile, creating it from the sign-up details the first time. */
export async function getMyAccount(user: VerifiedUser): Promise<MyAccount> {
  const { metadata } = user
  const { error: insertError } = await db()
    .from('profiles')
    .upsert(
      {
        id: user.uid,
        email: user.email,
        display_name: user.name,
        avatar_url: text(metadata.avatar_url, 1000),
      },
      { onConflict: 'id', ignoreDuplicates: true }
    )
  if (insertError) throw new Error(`profiles insert failed: ${insertError.message}`)

  const { data, error } = await db().from('profiles').select('*').eq('id', user.uid).single()
  if (error || !data) throw new Error(`profiles query failed: ${error?.message}`)

  // The sign-up form's details arrive as user metadata, which the user could have edited
  const age = ageFrom(metadata.date_of_birth)
  if (!data.age_verified && metadata.terms_accepted === true && age !== null && age >= 18) {
    return mapAccount(
      await update(user.uid, {
        first_name: text(metadata.first_name, 80),
        last_name: text(metadata.last_name, 80),
        date_of_birth: metadata.date_of_birth,
        age_verified: true,
        terms_accepted_at: new Date().toISOString(),
      })
    )
  }
  if (data.email !== user.email) return mapAccount(await update(user.uid, { email: user.email }))
  return mapAccount(data)
}

/** Applies the changes the user may make to their own account; anything else is ignored. */
export async function updateMyAccount(
  user: VerifiedUser,
  body: Record<string, unknown>
): Promise<MyAccount> {
  const current = await getMyAccount(user)
  const changes: Record<string, unknown> = {}

  if (body.displayName !== undefined) {
    const name = text(body.displayName, 80)
    if (!name) throw ApiError.of('account.api.nameRequired')
    changes.display_name = name
  }
  if (body.notifications && typeof body.notifications === 'object') {
    const sent = body.notifications as Record<string, unknown>
    changes.notification_settings = Object.fromEntries(
      Object.entries(current.notifications).map(([key, value]) => [
        key,
        typeof sent[key] === 'boolean' ? sent[key] : value,
      ])
    )
  }
  if (body.dateOfBirth !== undefined && !current.profile.ageVerified) {
    const age = ageFrom(body.dateOfBirth)
    if (age === null) throw ApiError.of('account.api.invalidBirthDate')
    if (age < 18) throw ApiError.of('account.api.mustBeAdult', 403)
    if (body.acceptTerms !== true) throw ApiError.of('account.api.mustAcceptTerms')
    changes.date_of_birth = body.dateOfBirth
    changes.age_verified = true
    changes.terms_accepted_at = new Date().toISOString()
  }
  if (body.locale !== undefined) {
    if (!isLocale(body.locale)) throw ApiError.of('account.api.invalidLocale')
    changes.locale = body.locale
  }
  if (body.photoURL !== undefined) {
    changes.avatar_url = await assertUploaded(user.uid, 'avatar', body.photoURL)
  }
  if (body.coverImageURL !== undefined) {
    changes.cover_image_url = await assertUploaded(user.uid, 'cover', body.coverImageURL)
  }
  if (Object.keys(changes).length === 0) return current

  const updated = mapAccount(await update(user.uid, changes))
  const { photoURL, coverImageURL } = current.profile
  if (changes.avatar_url && changes.avatar_url !== photoURL) {
    await deleteReplacedUpload(user.uid, photoURL)
  }
  if (changes.cover_image_url && changes.cover_image_url !== coverImageURL) {
    await deleteReplacedUpload(user.uid, coverImageURL ?? null)
  }
  return updated
}
