// The only file that touches Firebase. Loaded when someone signs in or opens Settings, so the page never waits for it.
import { initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithCredential, signInWithPopup, signOut } from 'firebase/auth'
import { collection, connectFirestoreEmulator, doc, getFirestore, onSnapshot, query, serverTimestamp, Timestamp, where, writeBatch } from 'firebase/firestore'
import type { Remote } from './logic/merge'

export interface Me { uid: string; email: string }

export function connect(config: Record<string, string>) {
  const app = initializeApp(config), auth = getAuth(app), db = getFirestore(app)
  if (import.meta.env.MODE === 'emulator') {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
    connectFirestoreEmulator(db, '127.0.0.1', 8180)
  }
  const board = (uid: string) => collection(db, 'users', uid, 'board')
  return {
    who: (f: (me: Me | null) => void) => onAuthStateChanged(auth, (u) => f(u && { uid: u.uid, email: u.email ?? '' })),
    async signIn(): Promise<Me> {
      const ask = new GoogleAuthProvider()
      ask.setCustomParameters({ prompt: 'select_account' })
      // The sync tests name who signs in, because the emulator's window is slow to answer. Not in the real build.
      const test = import.meta.env.MODE === 'emulator' && localStorage['test-user'] as string | undefined
      const { user } = test ? await signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: test, email: test, email_verified: true }))) : await signInWithPopup(auth, ask)
      return { uid: user.uid, email: user.email ?? '' }
    },
    pass: async () => { await auth.authStateReady(); return auth.currentUser?.getIdToken() ?? null },
    signOut: () => signOut(auth),
    /** What arrived after `since`, then each change as it comes. Only what the server has said counts, never a guess from the cache. */
    listen: (uid: string, since: number, got: (r: Remote[], upTo: number) => void, failed: () => void) =>
      onSnapshot(query(board(uid), where('s', '>', Timestamp.fromMillis(Math.max(0, since)))), { includeMetadataChanges: true }, (snap) => {
        if (snap.metadata.fromCache) return
        // All of them, not only what changed: some may have come in while the answer was still incomplete, and been passed over.
        const docs = snap.docs.filter((d) => !d.metadata.hasPendingWrites)
        got(docs.map((d) => { const { v, t } = d.data() as { v: string | null; t: number }; return { key: d.id, v, t } }),
          Math.max(0, ...docs.map((d) => (d.data() as { s: Timestamp }).s.toMillis())))
      }, failed),
    async send(uid: string, things: Remote[]) {
      const b = writeBatch(db)
      for (const { key, v, t } of things) b.set(doc(board(uid), key), { v, t, s: serverTimestamp() })
      await b.commit()
    },
  }
}
export type Link = ReturnType<typeof connect>
