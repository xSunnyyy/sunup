// Card and checking balances, and purchases, through this site's own server (`api/cards.ts`). Only its owner gets an answer.
import { useEffect, useState } from 'react'
import { pass } from './cloud'
import { nowIn } from './logic/dates'
import type { Card, Feed, Tx } from './logic/spend'
import { get, local, patch, setBank, useStore } from './store'

interface Plaid { create(o: { token: string; onSuccess(t: string, m: { institution?: { name?: string } | null }): void; onExit(e: { display_message?: string | null } | null): void }): { open(): void; destroy(): void } }
declare const window: Window & { Plaid?: Plaid }

const HOUR = 36e5
type Said = { status: number; error?: string } & Record<string, unknown>
async function ask(body: object): Promise<Said> {
  const token = await pass()
  if (!token) return { status: 401 }
  try {
    const r = await fetch('/api/cards', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(60e3) })
    return { ...(await r.json() as object), status: r.status }
  } catch { return { status: 0 } }
}

const may: Record<string, Promise<boolean>> = {}
/** True once the server says it is set up and that this person is its owner. */
export function useMine() {
  const { me } = useStore(), uid = me && !me.out ? me.uid : '', [yes, set] = useState('')
  useEffect(() => {
    if (uid) void (may[uid] ??= ask({ do: 'hi' }).then((r) => { if (r.status !== 200 && r.status !== 403 && r.status !== 404) delete may[uid]; return r.status === 200 })).then((ok) => ok && set(uid))
  }, [uid])
  return !!uid && yes === uid
}

const asked: Record<string, number> = {}
/** Each bank at most once an hour. Banks themselves only tell Plaid a few times a day. */
export async function syncCards(force = false) {
  const { me, banks, cards } = get(), now = Date.now()
  if (!me || me.out) return
  await Promise.all(Object.entries(banks).map(async ([id, { sealed }]) => {
    const was = cards[id], wait = was?.bad === 'wait' || !was ? HOUR / 60 : was.bad ? HOUR / 6 : HOUR
    if (!force && now - Math.max(asked[id] ?? 0, was?.bad ? 0 : was?.at ?? 0) < wait - 5e3) return
    asked[id] = now
    const r = await ask({ do: 'read', sealed }), { cards: all, banks: left, me: still } = get()
    if (left[id]?.sealed !== sealed || still?.uid !== me.uid) return // Removed while this was on its way.
    const old: Feed = all[id] ?? { at: 0, cards: [], tx: [] }
    patch({ cards: { ...all, [id]: r.status === 200
      ? { at: now, cards: r.cards as Card[], tx: r.tx as Tx[] }
      : { ...old, bad: r.status === 409 ? 'again' : r.status === 425 ? 'wait' : r.status === 400 ? 'key' : 'slow' } } })
  }))
}

const script = () => new Promise<Plaid>((ok, no) => {
  if (window.Plaid) return ok(window.Plaid)
  const s = document.createElement('script')
  s.src = 'https://cdn.plaid.com/link/v2/stable/link-initialize.js' // Plaid does not allow a copy of it.
  s.onload = () => (window.Plaid ? ok(window.Plaid) : no(new Error('plaid')))
  s.onerror = () => { s.remove(); no(new Error('plaid')) }
  document.head.append(s)
})

/** Opens Plaid's window to connect a bank, or to sign in to one again. Says what went wrong, or nothing. */
export async function connectBank(id?: string): Promise<string> {
  // A connection cannot be given back, so none is made that could not be saved.
  if (!local.set('banks', get().banks)) return 'This browser’s storage is full or blocked, so a bank could not be saved.'
  const slow = 'Plaid didn’t answer. Try again in a minute.'
  const [r, plaid] = await Promise.all([ask({ do: 'link', sealed: id && get().banks[id]?.sealed }), script().catch(() => null)])
  if (r.status === 401) return 'Sign in again in Settings first.'
  if (r.status !== 200 || !plaid) return r.status === 502 && r.error ? `Plaid said no: ${r.error}.` : slow
  return new Promise((done) => {
    const end = (s: string) => { h.destroy(); done(s) }
    const h = plaid.create({
      token: String(r.token),
      onExit: (e) => end(e ? e.display_message ?? slow : ''),
      async onSuccess(public_token, m) {
        if (id) { end(''); return void syncCards(true) }
        let a = await ask({ do: 'add', public_token })
        if (a.status !== 200) a = await ask({ do: 'add', public_token })
        if (a.status !== 200) return end('The bank was connected, but the last step failed. Try again.')
        const bank = { name: m.institution?.name ?? 'Bank', sealed: String(a.sealed) }
        if (!setBank(String(a.id), bank)) return end('Not saved. This browser’s storage is full or blocked.')
        end('')
        void syncCards()
      },
    })
    h.open()
  })
}
/** Ends Plaid's access too. */
export async function dropBank(id: string): Promise<string> {
  const bank = get().banks[id]
  if (!bank) return ''
  const r = await ask({ do: 'remove', sealed: bank.sealed })
  if (r.status !== 200 && r.status !== 400 && r.error !== 'ITEM_NOT_FOUND') return 'Couldn’t disconnect it. Try again in a minute.'
  return setBank(id, null) ? '' : 'Not saved. This browser’s storage is full or blocked.'
}
export const when = (at: number) => nowIn(new Date(at))
