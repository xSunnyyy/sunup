// Keeps this device and the signed-in account in step. The browser's own storage stays the board; the account is a copy.
import { join, readConfig, take, type Remote } from './logic/merge'
import type { Link, Me } from './firebase'
import { absorb, clearSamples, dirty, get, mark, onChange, setDirty, setMe, textOf, wipe } from './store'

const config = readConfig(import.meta.env.VITE_FIREBASE as string | undefined)
/** False on a copy that has not been given a Firebase project. Nothing about accounts is shown there. */
export const canSync = !!config

let link: Promise<Link> | null = null, user: Me | null | undefined, stop: (() => void) | null = null, ready = false, sending = false
/** Fetches Firebase. A failed try, such as with no connection, is forgotten so the next one can work. */
export const wake = () => (link ??= import('./firebase').then((m) => {
  const l = m.connect(config!)
  l.who((me) => { user = me; void attach() })
  return l
}).catch((e: unknown) => { link = null; throw e }))

const TOO_BIG = 900_000
/** Raise this when there is a new kind of thing to sync. 2 added goals and banks. */
const READS = 2

/** Listens when the person signed in is the one this device's board belongs to. Safe to call at any time. */
export async function attach() {
  const { me } = get()
  if (!canSync || !me) { stop?.(); stop = null; ready = false; return }
  const l = await wake().catch(() => null)
  if (!l || user === undefined || get().me?.uid !== me.uid) return
  if (user?.uid !== me.uid) { stop?.(); stop = null; ready = false; if (!me.out) setMe({ ...me, out: true }); return }
  if (me.out) setMe({ ...me, out: undefined })
  // A minute back, in case two changes landed out of order. Taking one twice does no harm.
  // Everything again after an update that can read more than the last: what the old version passed over is still there.
  stop ??= l.listen(me.uid, me.v === READS ? me.seen - 60e3 : 0, got, () => { stop = null; ready = false })
  void send()
}

function got(remote: Remote[], upTo: number) {
  const { me, items, files, prefs, hide } = get()
  if (!me) return
  if (!me.joined) {
    const has = new Set(remote.filter((r) => r.v != null).map((r) => r.key)), { drop, send, ticked } = join(items, remote)
    if (has.size && !clearSamples()) return
    const keys = [...send.map((id) => 'i_' + id), ...files.map((f) => 'f_' + encodeURIComponent(f.id)),
      ...(Object.keys(prefs).length ? ['s_prefs'] : []), ...(Object.keys(hide).length ? ['s_hide'] : [])].filter((k) => !has.has(k))
    if (!absorb([...drop.map((id) => ({ key: 'i_' + id, v: null })), ...ticked.map(([id, v]) => ({ key: 'i_' + id, v: JSON.stringify(v) }))])) return
    setMe({ ...me, top: Math.max(me.top ?? 0, ...remote.map((r) => r.t)) }) // So that what was ticked counts as newer than the account's.
    mark(...keys, ...ticked.map(([id]) => 'i_' + id))
  }
  const waiting = dirty(), won = take(remote, waiting)
  // When this browser refuses to save, the same changes are asked for again next time.
  if (!absorb(won.filter((r) => r.v !== textOf(r.key)))) return
  const left = dirty()
  for (const r of won) if (left[r.key] === waiting[r.key]) delete left[r.key]
  setDirty(left)
  setMe({ ...get().me!, joined: true, v: READS, seen: Math.max(me.seen, upTo), top: Math.max(me.top ?? 0, ...remote.map((r) => r.t)) })
  ready = true
  void send()
}

async function send() {
  const { me } = get()
  if (!ready || sending || !me || !link) return
  sending = true
  try {
    for (;;) {
      const things: Remote[] = []
      let size = 0
      for (const [key, t] of Object.entries(dirty())) {
        const v = textOf(key), n = v ? new Blob([v]).size : 0
        if (n > TOO_BIG) continue // It stays here, and Settings says so.
        if (things.length === 200 || size + n > 4e6) break
        things.push({ key, v, t })
        size += n
      }
      if (!things.length) break
      await (await link).send(me.uid, things) // With no connection this waits until there is one.
      if (get().me?.uid !== me.uid) break
      const left = dirty()
      for (const { key, t } of things) if (left[key] === t) delete left[key]
      setDirty(left)
    }
  } catch { /* It stays in the list, and is tried again within a minute. */ } finally { sending = false }
}
onChange(() => void send())
// Back from sleep or offline: there may be something to send.
if (canSync) addEventListener('online', () => void attach())

export const waiting = (d: Record<string, number>) => {
  const big = Object.keys(d).filter((k) => k.startsWith('f_') && new Blob([textOf(k) ?? '']).size > TOO_BIG)
  const rest = Object.entries(d).filter(([k]) => !big.includes(k))
  return { count: rest.length, since: rest.length ? Math.min(...rest.map(([, t]) => t)) : 0, big: big.map((k) => decodeURIComponent(k.slice(2)).replace(/^file:/, '')) }
}

/** Proof of who is signed in, for this site's own server. Null when nobody is. */
export const pass = async () => (await wake().catch(() => null))?.pass() ?? null

/** Says why when it did not work. Nothing when they closed the window themselves. */
export async function signIn(): Promise<string> {
  try {
    const l = await wake(), who = await l.signIn(), { me } = get()
    if (me && me.uid !== who.uid) {
      await l.signOut()
      return `This device holds the board of ${me.email}. Sign in as them, or sign out first.`
    }
    user = who
    setMe({ seen: 0, ...me, ...who, out: undefined })
    await attach()
    return ''
  } catch (e) {
    const code = String((e as { code?: string }).code)
    return /closed-by-user|cancelled-popup/.test(code) ? '' : /popup-blocked/.test(code) ? 'The browser blocked the sign-in window. Allow pop-ups for this page, then try again.'
      : /unauthorized-domain/.test(code) ? 'This address isn’t on the list of authorized domains in Firebase.' : 'Couldn’t sign in. Check your connection and try again.'
  }
}
/** Leaves nothing of theirs on this device. */
export async function leave() {
  stop?.(); stop = null; ready = false
  const l = await wake().catch(() => null)
  await l?.signOut().catch(() => {})
  wipe()
  location.reload()
}
