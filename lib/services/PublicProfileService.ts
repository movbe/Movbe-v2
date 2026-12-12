import { doc, getDoc, setDoc } from 'firebase/firestore'

import { db } from '../firebase/config'
import { PublicProfile, UserProfile } from '../types/entities/user'

const PUBLIC_FIELDS = ['displayName', 'photoURL', 'coverImageURL', 'createdAt'] as const

/** Only the fields other people may see; firestore.rules enforces the same list. */
export function toPublicFields(profile: Partial<UserProfile>): Partial<PublicProfile> {
  return Object.fromEntries(
    PUBLIC_FIELDS.filter(key => profile[key] !== undefined).map(key => [key, profile[key]])
  )
}

/**
 * Copies the public part of a profile to `publicProfiles` (the `users` document is private).
 * Never throws: failing to publish a name must not break signing in or saving a profile.
 */
export async function savePublicProfile(uid: string, profile: Partial<UserProfile>): Promise<void> {
  const fields = toPublicFields(profile)
  if (Object.keys(fields).length === 0) return
  try {
    await setDoc(doc(db, 'publicProfiles', uid), { uid, ...fields }, { merge: true })
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Could not save the public profile:', error)
  }
}

/** Null when the user doesn't exist or hasn't signed in since publicProfiles was introduced. */
export async function getPublicProfile(uid: string): Promise<PublicProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'publicProfiles', uid))
    return snap.exists() ? (snap.data() as PublicProfile) : null
  } catch {
    return null
  }
}
