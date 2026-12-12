import { deleteUser, type User } from 'firebase/auth'
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  where,
  writeBatch,
} from 'firebase/firestore'
import { deleteObject, listAll, ref } from 'firebase/storage'

import { authFetch } from '@/lib/auth/authFetch'

import { db, storage } from '../firebase/config'

import { twoFactorService } from './TwoFactorService'

/** Firebase only deletes accounts that signed in within the last 5 minutes. */
const RECENT_LOGIN_MS = 4 * 60 * 1000
const BATCH_SIZE = 200

const STORAGE_FOLDERS = ['videos', 'thumbnails', 'avatars', 'covers']

/** Everything the user created or that points at them, by the field holding their uid. */
export const OWNED_DOCUMENTS: Array<[collection: string, field: string]> = [
  ['comments', 'userId'],
  ['videoLikes', 'userId'],
  ['videoRatings', 'userId'],
  ['videoViews', 'userId'],
  ['videoViews', 'uploaderId'],
  ['subscriptions', 'subscriberId'],
  ['subscriptions', 'channelId'],
  ['videos', 'uploaderId'],
]

export class AccountDeletionError extends Error {}

/** True when the password must be typed (email accounts whose sign-in is not recent). */
export async function needsPassword(user: User): Promise<boolean> {
  const usesPassword = user.providerData.some(p => p.providerId === 'password')
  return usesPassword && !(await signedInRecently(user))
}

async function signedInRecently(user: User): Promise<boolean> {
  const { authTime } = await user.getIdTokenResult()
  return Date.now() - Date.parse(authTime) < RECENT_LOGIN_MS
}

async function confirmIdentity(user: User, password?: string): Promise<void> {
  if (await signedInRecently(user)) return
  // Re-authenticating needs the second factor too; a fresh sign-in already handles that
  if (await twoFactorService.is2FAEnabled(user)) {
    throw new AccountDeletionError(
      'Tu cuenta usa verificación en dos pasos. Cierra sesión, vuelve a entrar y elimina la cuenta antes de 4 minutos.'
    )
  }
  const result = await twoFactorService.reauthenticateUser(user, password)
  if (!result.success) {
    throw new AccountDeletionError('No pudimos confirmar tu identidad. Revisa tu contraseña.')
  }
  await user.getIdToken(true)
}

/** Deletes a user's documents page by page. */
export async function deleteOwnedDocuments(uid: string): Promise<void> {
  for (const [name, field] of OWNED_DOCUMENTS) {
    for (;;) {
      const page = await getDocs(
        query(collection(db, name), where(field, '==', uid), limit(BATCH_SIZE))
      )
      if (page.empty) break
      const batch = writeBatch(db)
      page.docs.forEach(d => batch.delete(d.ref))
      await batch.commit()
    }
  }
  for (const name of ['userSettings', 'publicProfiles', 'users']) {
    await deleteDoc(doc(db, name, uid))
  }
}

/**
 * Deletes the account and its data for good. Each step can be repeated, and the sign-in
 * itself goes last, so after a failure the user can still sign in and try again.
 */
export async function deleteAccount(user: User, password?: string): Promise<void> {
  await confirmIdentity(user, password)

  // Listed first: if we may not see the files, stop before anything is deleted
  const folders = await Promise.all(
    STORAGE_FOLDERS.map(folder => listAll(ref(storage, `${folder}/${user.uid}`)))
  )

  // Stops Mercado Pago charges, then deletes voice notes, shares, team and plan
  const res = await authFetch('/api/v1/account', { method: 'DELETE' })
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string }
    throw new AccountDeletionError(body.error || 'No se pudo eliminar la cuenta.')
  }

  for (const item of folders.flatMap(f => f.items)) {
    await deleteObject(item).catch((error: { code?: string }) => {
      if (error.code !== 'storage/object-not-found') throw error
    })
  }
  await deleteOwnedDocuments(user.uid)
  await deleteUser(user)
}
