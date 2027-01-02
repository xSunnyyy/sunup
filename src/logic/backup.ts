import { D, isZone, ymd } from './dates'
import type { Bank } from './spend'
import type { CalFile, Item, Items, Kind, Prefs, Repeat } from './types'

const KINDS: Kind[] = ['event', 'task', 'bill', 'payday', 'note', 'goal', 'link']
const REPEATS: Repeat[] = ['', 'daily', 'weekdays', 'days', 'weekly', 'biweekly', 'semimonthly', 'monthly', 'yearly']

export interface Backup { items: Items; prefs: Prefs; hide: Record<string, true> }

/** The calendar's address and key stay out: the file may end up anywhere. */
export const writeBackup = ({ items, prefs, hide }: Backup, saved: string) => JSON.stringify({
  app: 'morning-board', version: 1, saved, prefs, hide,
  items: Object.fromEntries(Object.entries(items).filter(([, v]) => !v.sample)),
}, null, 1)

type Loose = Record<string, unknown>
const obj = (x: unknown): Loose => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Loose) : {})
const day = (x: unknown) => (typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x) && ymd(D(x)) === x ? x : undefined)
const num = (x: unknown, min: number, max: number) => (typeof x === 'number' && x >= min && x <= max ? x : undefined)

/** An address to link to: https, or nothing. */
export const site = (x: unknown) => { try { const u = new URL(String(x)); return u.protocol === 'https:' && u.hostname.includes('.') ? u.href : undefined } catch { return undefined } }

export function readItem(x: unknown): Item | null {
  const v = obj(x), kind = v.kind as Kind, date = day(v.date)
  if (!KINDS.includes(kind) || typeof v.name !== 'string' || !v.name.trim() || (kind !== 'note' && kind !== 'goal' && kind !== 'link' && !date) || (kind === 'link' && !site(v.url))) return null
  const days = Array.isArray(v.days) ? [...new Set(v.days.filter((d) => Number.isInteger(num(d, 0, 6))))] : []
  const was = v.was ? obj(v.was) : null
  const it: Item = {
    kind, name: v.name, date, time: num(v.time, 0, 23.999), dur: num(v.dur, 0.01, 24 * 366),
    repeat: REPEATS.includes(v.repeat as Repeat) && (v.repeat !== 'days' || days.length) ? (v.repeat as Repeat) : undefined, dom: num(v.dom, 1, 31), days: v.repeat === 'days' && days.length ? days : undefined, anchor: day(v.anchor),
    was: was ? { time: num(was.time, 0, 23.999) ?? null, dur: num(was.dur, 0.01, 24 * 366) ?? null } : undefined,
    done: day(v.done), last: day(v.last), amount: num(v.amount, 0, 1e9), saved: num(v.saved, 0, 1e9), url: kind === 'link' ? site(v.url) : undefined, auto: v.auto === true || undefined, early: v.early === true || undefined,
    paid: v.paid ? Object.fromEntries(Object.entries(obj(v.paid)).filter((e): e is [string, string] => !!day(e[0]) && !!day(e[1]))) : undefined,
    skip: Array.isArray(v.skip) ? v.skip.filter((d) => day(d)) : undefined, until: day(v.until), at: num(v.at, 0, 1e15),
  }
  return JSON.parse(JSON.stringify(it)) as Item // Drops what is not set.
}

/** Reads a backup, or the prototype's own items. Nothing in the file is trusted. Throws when it is neither. */
export function readBackup(text: string): Backup & { skipped: number } {
  const file = obj(JSON.parse(text)), all = Object.entries(obj(file.items ?? file)).filter(([id]) => id !== 'settings')
  const good = all.flatMap(([id, x]): [string, Item][] => { const v = /^[\w-]{1,80}$/.test(id) && id !== '__proto__' ? readItem(x) : null; return v ? [[id, v]] : [] })
  if (!good.length && (all.length || !file.items)) throw new Error('not a backup')
  return { items: Object.fromEntries(good), skipped: all.length - good.length, prefs: readPrefs(file.prefs), hide: readHide(file.hide) }
}
const ids = (a: unknown[]) => a.filter((x): x is string => typeof x === 'string' && x.length < 100).slice(0, 200)
export function readPrefs(x: unknown): Prefs {
  const p = obj(x), place = obj(p.place), lat = num(place.lat, -90, 90), lon = num(place.lon, -180, 180)
  return { ...(typeof place.name === 'string' && lat != null && lon != null && { place: { name: place.name, lat, lon } }), ...(p.hush === true && { hush: true }), ...(isZone(p.zone) && { zone: p.zone }), ...(num(p.limit, 1, 1e9) && { limit: p.limit as number }),
    ...(Array.isArray(p.accounts) && { accounts: ids(p.accounts) }), ...(Array.isArray(p.links) && { links: ids(p.links) }),
    ...(!!p.names && typeof p.names === 'object' && { names: Object.fromEntries(Object.entries(obj(p.names)).filter((e): e is [string, string] => typeof e[1] === 'string' && !!e[1].trim() && e[1].length <= 40).slice(0, 200)) }) }
}
export const readHide = (x: unknown): Record<string, true> => Object.fromEntries(Object.entries(obj(x)).filter((e) => e[1] === true).map(([k]) => [k, true]))
export const SCRIPT = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/
/** The calendar script as another device shared it. */
export function readConn(x: unknown): { url: string; key: string } | null {
  const { url, key } = obj(x)
  return typeof url === 'string' && SCRIPT.test(url) && typeof key === 'string' && key ? { url, key } : null
}
/** A connected bank as another device saved it. */
export function readBank(x: unknown): Bank | null {
  const { name, sealed } = obj(x)
  return typeof name === 'string' && typeof sealed === 'string' && sealed ? { name, sealed } : null
}
/** A calendar file as another device saved it. */
export function readFile(x: unknown): CalFile | null {
  const f = obj(x), ok = (e: unknown) => { const v = obj(e); return typeof v.id === 'string' && typeof v.name === 'string' && !!day(v.date) }
  return typeof f.id === 'string' && typeof f.name === 'string' && !!day(f.on) && isZone(f.zone) && Array.isArray(f.ev) ? { id: f.id, name: f.name, on: f.on as string, zone: f.zone as string, ev: (f.ev as CalFile['ev']).filter(ok) } : null
}
