import { useSyncExternalStore } from 'react'
import { readBackup, writeBackup } from './logic/backup'
import { deviceZone, isZone, nowIn, plus, setZone } from './logic/dates'
import { rezone } from './logic/google'
import { readIcs } from './logic/ics'
import type { CalFile, Feeds, GCal, Item, Items, Prefs } from './logic/types'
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

export interface State { items: Items; gcal: GCal
  /** Calendar files added in Settings. */
  files: CalFile[]
  /** Google Calendar and the files together. Worked out, never saved. */
  cal: GCal
  feeds: Feeds; hide: Record<string, true>; mode: 'light' | 'dark'
  prefs: Prefs
  /** Where the Apps Script is, and the key it asks for. Kept on this device only. */
  conn: { url: string; key: string } | null
  /** How the last calendar request went: fine, under way, key refused, or no answer. */
  link: '' | 'busy' | 'off' | 'slow'
}
export type Undo = { id: string; was: Item | null }[]

const noCal: GCal = { at: 0, cals: [], ev: [] }
const together = (g: GCal, files: CalFile[]): GCal => (files.length ? { ...g, at: g.at || 1, cals: [...g.cals, ...files], ev: [...g.ev, ...files.flatMap((f) => f.ev)] } : g)
const load = (): State => withCal({
  items: local.get<Items>('items', {}),
  gcal: local.get('gcal', noCal),
  files: local.get<CalFile[]>('files', []),
  feeds: local.get<Feeds>('feeds', {}),
  hide: local.get('hide', {}),
  prefs: local.get('prefs', {}),
  conn: local.get<State['conn']>('conn', null),
  link: '',
  mode: document.documentElement.dataset.mode === 'dark' ? 'dark' : 'light',
})
function withCal(s: Omit<State, 'cal'>): State { return { ...s, cal: together(s.gcal, s.files) } }

const zoneOf = (p: Prefs) => (isZone(p.zone) ? p.zone : deviceZone())
setZone(zoneOf(local.get('prefs', {})))

let seeded = localStorageHasItems()
function localStorageHasItems() { try { return localStorage.getItem('mb-items') != null } catch { return true } }
if (!seeded) {
  const s = sample(nowIn().T)
  seeded = local.set('items', s.items) && local.set('gcal', s.gcal) && local.set('feeds', s.feeds)
}

let state = load()
const subs = new Set<() => void>()
const emit = (next: Partial<State>) => { state = { ...state, ...next }; if (next.gcal || next.files) state = withCal(state); subs.forEach((f) => f()) }
// Another tab saved something.
addEventListener('storage', (e) => { if (e.key?.startsWith('mb-') && e.key !== 'mb-draft') { emit({ ...load(), link: state.link }); applyZone() } })

export const get = () => state
/** Changes settings or feeds, and saves everything but the passing state of the link. */
export function patch(next: Partial<Pick<State, 'gcal' | 'files' | 'feeds' | 'prefs' | 'hide' | 'conn' | 'link'>>) {
  for (const [k, v] of Object.entries(next)) if (k !== 'link') local.set(k, v)
  emit(next)
  if (next.prefs) applyZone()
}
/** Moves the board to the time zone in Settings, or the device's. Saved events follow; hourly rain waits for a new forecast. */
export function applyZone() {
  const zone = zoneOf(state.prefs), { gcal, files, feeds } = state, w = feeds.weather
  setZone(zone)
  if (gcal.at > 1 && gcal.zone !== zone) patch({ gcal: { ...gcal, zone, ev: gcal.ev.map(rezone) } })
  if (files.some((f) => f.zone !== zone)) patch({ files: files.map((f) => ({ ...f, zone, ev: f.ev.map(rezone) })) })
  if (w?.at && w.zone !== zone && w.hours) patch({ feeds: { ...feeds, weather: { ...w, hours: undefined } } })
}
applyZone()
export const disconnect = () => patch({ conn: null, link: '', gcal: noCal })

/**
 * Adds a calendar file, in place of an older copy with the same name. Throws when it is not one. Null when it could
 * not be saved. It holds a month back and a year ahead: repeats have no end, and the file is a copy that ages.
 */
export function addFile(file: string, text: string): { name: string; count: number; again: boolean; unsure: boolean; undo: () => void } | null {
  const { T } = nowIn(), { files, gcal } = state
  const name = file.replace(/\.ics$/i, '').replace(/ ?\(\d+\)$/, '').trim() || 'Calendar', id = 'file:' + name
  const { ev, unsure } = readIcs(text, id, plus(T, -31), plus(T, 366))
  const next = [...files.filter((f) => f.id !== id), { id, name, on: T, zone: zoneOf(state.prefs), ev }]
  if (!local.set('files', next)) return null
  patch({ files: next, ...(gcal.sample && { gcal: noCal }) }) // Example events would pass for real ones.
  return { name, count: ev.length, again: next.length === files.length, unsure, undo: () => patch({ files, gcal: gcal.sample ? gcal : state.gcal }) }
}
/** Returns a function that puts it back. */
export function dropFile(id: string): () => void {
  const { files } = state
  patch({ files: files.filter((f) => f.id !== id) })
  return () => patch({ files })
}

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
  document.querySelector<HTMLMetaElement>('meta[name=theme-color]')!.content = mode === 'dark' ? '#2F3A4D' : '#172033'
  local.set('mode', mode)
  emit({ mode })
}
/** Drops the examples. Returns a function that puts them back. */
export function clearSamples(): (() => void) | null {
  const { gcal, feeds } = state
  const back = put(Object.entries(state.items).filter(([, v]) => v.sample).map(([id]) => [id, null]))
  if (!back) return null
  // A forecast with a time on it is a real one.
  patch({ gcal: gcal.sample ? noCal : gcal, feeds: feeds.sample ? { weather: feeds.weather?.at ? feeds.weather : undefined, homelab: feeds.homelab?.live ? feeds.homelab : undefined } : feeds })
  return () => { restore(back); patch({ gcal, feeds }) }
}
export const backupText = () => writeBackup(state, nowIn().T)
/**
 * Adds a backup to what is here. The same item is replaced by the one in the file, and nothing else is removed but
 * the examples and a second payday. Throws when the file is not a backup. Null when nothing could be saved.
 */
export function restoreBackup(text: string): { count: number; skipped: number; undo: () => void } | null {
  const file = readBackup(text), { prefs, hide } = state, added = Object.entries(file.items)
  const unclear = clearSamples()
  if (!unclear) return null
  const twice = added.some(([, v]) => v.kind === 'payday') ? Object.keys(state.items).filter((id) => state.items[id]!.kind === 'payday' && !file.items[id]) : []
  const back = put([...twice.map((id): [string, null] => [id, null]), ...added])
  if (!back) { unclear(); return null }
  patch({ prefs: { ...prefs, ...file.prefs }, hide: { ...hide, ...file.hide } })
  return { count: added.length, skipped: file.skipped, undo: () => { restore(back); patch({ prefs, hide }); unclear() } }
}
// Asks the browser not to clear this page's data when space runs low, once there is something to lose.
if (Object.values(state.items).some((v) => !v.sample)) void navigator.storage?.persist?.()

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
