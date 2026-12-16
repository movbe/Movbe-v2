import type { MyAccount } from '@/lib/account/profile'
import { apiJson, authFetch } from '@/lib/auth/authFetch'
import {
  type AppUser,
  confirmPassword,
  hasSecondFactor,
  signOut,
  usesPassword,
} from '@/lib/auth/session'
import { translate } from '@/lib/i18n'
import type { NotificationSettings } from '@/lib/types/entities/user'

import { uploadFile } from './uploadFile'

/** The signed-in user's own account, through /api/v1/me. */

export const getMyAccount = () => apiJson<MyAccount>('/api/v1/me')

export const updateMyAccount = (changes: {
  displayName?: string
  notifications?: Partial<NotificationSettings>
  dateOfBirth?: string
  acceptTerms?: boolean
  photoURL?: string
  coverImageURL?: string
  locale?: 'es' | 'en'
}) => apiJson<MyAccount>('/api/v1/me', 'PATCH', changes)

const MB = 1024 * 1024

async function changeImage(kind: 'avatar' | 'cover', file: File, maxMb: number) {
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
    throw new Error(translate('account.errors.imageType'))
  }
  if (file.size > maxMb * MB)
    throw new Error(translate('account.errors.imageTooLarge', { max: maxMb }))
  const url = await uploadFile(kind, file)
  return updateMyAccount(kind === 'avatar' ? { photoURL: url } : { coverImageURL: url })
}

export const changeAvatar = (file: File) => changeImage('avatar', file, 5)
export const changeCover = (file: File) => changeImage('cover', file, 10)

/**
 * Deletes the account for good. The server asks for a recent sign-in: the password gives one
 * on the spot; Google and two-step accounts have to sign in again first.
 */
export async function deleteAccount(user: AppUser, password?: string): Promise<void> {
  const headers = new Headers()
  if (password && user.email && usesPassword(user) && !(await hasSecondFactor())) {
    headers.set('Authorization', `Bearer ${await confirmPassword(user.email, password)}`)
  }
  const res = await authFetch('/api/v1/account', { method: 'DELETE', headers })
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string; code?: string }
    throw new Error(
      body.code === 'recent_login'
        ? translate('account.errors.recentLogin')
        : body.error || translate('settings.accountDeleteError')
    )
  }
  await signOut().catch(() => {}) // The account no longer exists; this only clears the browser
}
