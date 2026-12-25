import { useSyncExternalStore } from 'react'
import { nowIn } from './logic/dates'
import type { Feeds, GCal, Item, Items } from './logic/types'
import { sample } from './sample'

// Same keys as the prototype, so its saved data opens here.
export const local = {
  get<T>(k: string, d: T): T {
    try { return (JSON.parse(localStorage.getItem('mb-' + k) ?? 'null') as T) ?? d } catch { return d }
  },
  /** False when the browser refused, so the caller can keep the text on screen. */
  set(k: string, v: unknown): boolean {
    try { localStorage.setItem('mb-' + k, JSON.stringify(v)); return true } catch { return false }
  },
}

export interface State { items: Items; gcal: GCal; feeds: Feeds; hide: Record<string, true>; mode: 'light' | 'dark' }
export type Undo = { id: string; was: Item | null }[]

const noCal: GCal = { at: 0, cals: [], ev: [] }
const load = (): State => ({
  items: local.get<Items>('items', {}),
  gcal: local.get('gcal', noCal),
  feeds: local.get<Feeds>('feeds', {}),
  hide: local.get('hide', {}),
  mode: document.documentElement.dataset.mode === 'dark' ? 'dark' : 'light',
})

let seeded = localStorageHasItems()
function localStorageHasItems() { try { return localStorage.getItem('mb-items') != null } catch { return true } }
if (!seeded) {
  const s = sample(nowIn().T)
  seeded = local.set('items', s.items) && local.set('gcal', s.gcal) && local.set('feeds', s.feeds)
}

let state = load()
const subs = new Set<() => void>()
const emit = (next: Partial<State>) => { state = { ...state, ...next }; subs.forEach((f) => f()) }
// Another tab saved something.
addEventListener('storage', (e) => { if (e.key?.startsWith('mb-') && e.key !== 'mb-draft') emit(load()) })

export const useStore = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => state)

/** Writes several items at once. Returns what they were, or null if nothing could be saved. */
export function put(changes: [string, Item | null][]): Undo | null {
  const items = { ...state.items }
  const back = changes.map(([id]) => ({ id, was: items[id] ?? null }))
  for (const [id, v] of changes) if (v) items[id] = v; else delete items[id]
  if (!local.set('items', items)) return null
  emit({ items })
  return back
}
export const restore = (u: Undo) => put(u.map(({ id, was }) => [id, was]))
export const item = (id: string) => state.items[id]

export function setHide(cal: string, hidden: boolean) {
  const hide = { ...state.hide }
  if (hidden) hide[cal] = true; else delete hide[cal]
  local.set('hide', hide)
  emit({ hide })
}
export function setMode(mode: State['mode']) {
  document.documentElement.dataset.mode = mode
  local.set('mode', mode)
  emit({ mode })
}
/** Drops the examples. Returns a function that puts them back. */
export function clearSamples(): (() => void) | null {
  const { gcal, feeds } = state
  const back = put(Object.entries(state.items).filter(([, v]) => v.sample).map(([id]) => [id, null]))
  if (!back) return null
  const feed = (g: GCal, f: Feeds) => { local.set('gcal', g); local.set('feeds', f); emit({ gcal: g, feeds: f }) }
  feed(gcal.sample ? noCal : gcal, feeds.sample ? {} : feeds)
  return () => { restore(back); feed(gcal, feeds) }
}
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
