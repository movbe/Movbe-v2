import fs from 'fs'

import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app'
import {
  addDoc,
  collection,
  connectFirestoreEmulator,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  increment,
  query,
  setDoc,
  updateDoc,
  where,
  type Firestore,
} from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Runs the real firestore.rules, and the app's own services, in the Firestore emulator.
 * Skipped unless FIRESTORE_EMULATOR_HOST is set, e.g.:
 *   npx firebase-tools emulators:exec --only firestore --project demo-movbe "npx vitest run tests/firestoreRules.test.ts"
 */
const HOST = process.env.FIRESTORE_EMULATOR_HOST
const PROJECT = 'demo-movbe'

const current = vi.hoisted(() => ({ db: null as unknown }))
vi.mock('@/lib/firebase/config', () => ({
  get db() {
    return current.db
  },
  storage: {},
  auth: {},
}))
vi.mock('@/lib/firebase', () => ({
  get db() {
    return current.db
  },
  auth: {},
}))
vi.mock('@/lib/services/TwoFactorService', () => ({ twoFactorService: {} }))
vi.mock('firebase/storage', () => ({ getStorage: () => ({}), ref: () => ({}) }))

describe.skipIf(!HOST)('firestore.rules', () => {
  const apps: FirebaseApp[] = []
  let ana: Firestore
  let leo: Firestore
  let guest: Firestore

  const connect = (uid: string | null) => {
    const app = initializeApp({ projectId: PROJECT, apiKey: 'x' }, uid ?? 'guest')
    apps.push(app)
    const db = getFirestore(app)
    const [host, port] = HOST!.split(':')
    connectFirestoreEmulator(db, host, Number(port), uid ? { mockUserToken: { sub: uid } } : {})
    return db
  }
  const as = (db: Firestore) => (current.db = db)
  const denied = (p: Promise<unknown>) =>
    expect(p).rejects.toMatchObject({ code: 'permission-denied' })

  const video = (uploaderId: string) => ({
    uploaderId,
    title: 't',
    visibility: 'public',
    status: 'published',
    viewCount: 0,
    likeCount: 0,
    dislikeCount: 0,
    commentCount: 0,
  })

  beforeAll(async () => {
    const res = await fetch(`http://${HOST}/emulator/v1/projects/${PROJECT}:securityRules`, {
      method: 'PUT',
      body: JSON.stringify({
        rules: {
          files: [{ name: 'firestore.rules', content: fs.readFileSync('firestore.rules', 'utf8') }],
        },
      }),
    })
    expect(res.status, await res.text()).toBe(200)
    ana = connect('ana')
    leo = connect('leo')
    guest = connect(null)
  })
  beforeEach(async () => {
    await fetch(`http://${HOST}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, {
      method: 'DELETE',
    })
    await setDoc(doc(ana, 'users/ana'), {
      uid: 'ana',
      email: 'ana@private.test',
      dateOfBirth: '1990-01-01',
      displayName: 'Ana',
      role: 'normal',
    })
    await setDoc(doc(ana, 'videos/v1'), video('ana'))
  })
  afterAll(() => Promise.all(apps.map(a => deleteApp(a))))

  it('keeps email and birth date private, with a public profile for the rest', async () => {
    expect((await getDoc(doc(ana, 'users/ana'))).data()!.email).toBe('ana@private.test')
    await denied(getDoc(doc(leo, 'users/ana')))
    await denied(getDocs(collection(leo, 'users')))
    await denied(getDoc(doc(guest, 'users/ana')))

    const { EnhancedUserService } = await import('@/lib/services/EnhancedUserService')
    const service = new EnhancedUserService()
    as(ana)
    await service.createOrUpdateUser({ uid: 'ana', email: 'ana@private.test' } as never)
    as(guest)
    expect(await service.getUserById('ana')).toEqual({
      uid: 'ana',
      displayName: 'Ana',
      photoURL: null,
    })
    await denied(setDoc(doc(ana, 'publicProfiles/ana'), { uid: 'ana', email: 'x' }))
    await denied(setDoc(doc(leo, 'publicProfiles/ana'), { uid: 'ana', displayName: 'Fake' }))
  })

  it('blocks giving yourself a role', async () => {
    await denied(updateDoc(doc(ana, 'users/ana'), { role: 'admin' }))
    await denied(setDoc(doc(leo, 'users/leo'), { uid: 'leo', role: 'creator' }))
  })

  it('lets likes and views move by one only', async () => {
    const { VideoInteractionService } = await import('@/lib/services/VideoInteractionService')
    const likes = new VideoInteractionService()
    as(leo)
    await likes.toggleVideoLike('leo', 'v1', true)
    await likes.toggleVideoLike('leo', 'v1', false)
    expect((await getDoc(doc(leo, 'videos/v1'))).data()).toMatchObject({
      likeCount: 0,
      dislikeCount: 1,
    })
    await likes.rateVideo('leo', 'v1', 4)
    expect((await getDoc(doc(leo, 'videos/v1'))).data()).toMatchObject({ rating: 4 })

    await updateDoc(doc(guest, 'videos/v1'), { viewCount: increment(1) })
    await denied(updateDoc(doc(guest, 'videos/v1'), { viewCount: 9999 }))
    await denied(updateDoc(doc(leo, 'videos/v1'), { likeCount: 9999 }))
    await denied(updateDoc(doc(leo, 'videos/v1'), { rating: 500, ratingCount: 1 }))
    await denied(updateDoc(doc(ana, 'videos/v1'), { likeCount: 9999 }))
    await denied(updateDoc(doc(leo, 'videos/v1'), { title: 'hacked' }))
    await updateDoc(doc(ana, 'videos/v1'), { thumbnailURL: 'https://x.test/t.jpg' })
    await denied(setDoc(doc(leo, 'videos/v2'), { ...video('leo'), viewCount: 5000 }))
  })

  it('shows viewing history only to the viewer and the uploader, and feeds analytics', async () => {
    const { VideoService } = await import('@/lib/services/VideoService')
    const { AnalyticsService } = await import('@/lib/services/AnalyticsService')
    as(leo)
    await new VideoService().recordVideoView('v1', 'ana', 'leo')
    await denied(getDocs(collection(leo, 'videoViews')))
    await denied(getDocs(query(collection(guest, 'videoViews'), where('videoId', '==', 'v1'))))
    await denied(
      addDoc(collection(leo, 'videoViews'), { videoId: 'v1', uploaderId: 'leo', userId: 'leo' })
    )

    as(ana)
    const days = await new AnalyticsService().getViewData('ana', '7d')
    expect(days.reduce((sum, d) => sum + d.views, 0)).toBe(1)
  })

  it("deletes all of a user's documents and nobody else's", async () => {
    await setDoc(doc(leo, 'videos/v2'), video('leo'))
    for (const [db, uid] of [
      [ana, 'ana'],
      [leo, 'leo'],
    ] as const) {
      await setDoc(doc(db, `publicProfiles/${uid}`), { uid, displayName: uid })
      await setDoc(doc(db, `userSettings/${uid}`), { userId: uid })
      const other = uid === 'ana' ? 'v2' : 'v1'
      const uploaderId = uid === 'ana' ? 'leo' : 'ana'
      await setDoc(doc(db, `comments/${uid}`), { userId: uid, videoId: other })
      await setDoc(doc(db, `videoLikes/${uid}`), { userId: uid, videoId: other })
      await setDoc(doc(db, `videoRatings/${uid}`), { userId: uid, videoId: other, rating: 3 })
      await setDoc(doc(db, `videoViews/${uid}`), { userId: uid, videoId: other, uploaderId })
      await setDoc(doc(db, `subscriptions/${uid}`), { subscriberId: uid, channelId: uploaderId })
    }
    const { deleteOwnedDocuments } = await import('@/lib/services/AccountDeletionService')
    as(ana)
    await deleteOwnedDocuments('ana')

    for (const path of ['videos/v1', 'publicProfiles/ana', 'comments/ana', 'subscriptions/ana']) {
      expect((await getDoc(doc(leo, path))).exists(), path).toBe(false)
    }
    // Leo followed Ana and watched her video: those records point at her, so they go too
    expect((await getDoc(doc(leo, 'subscriptions/leo'))).exists()).toBe(false)
    for (const path of ['videos/v2', 'comments/leo', 'videoLikes/leo', 'userSettings/leo']) {
      expect((await getDoc(doc(leo, path))).exists(), path).toBe(true)
    }
    for (const name of ['users', 'userSettings']) {
      expect((await getDoc(doc(ana, `${name}/ana`))).exists(), name).toBe(false)
    }
    await denied(deleteDoc(doc(ana, 'videos/v2')))
  })
})
