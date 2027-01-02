// How a device and an account come to agree. Everything on the board is one of these things, by key:
// i_ an item, f_ a calendar file, s_prefs and s_hide the settings, s_conn the calendar script's address and key, b_ a bank.
import type { Item, Items } from './types'

/** One thing as the account holds it. No text means it was deleted. `t` is when it was changed, by that device's clock. */
export interface Remote { key: string; v: string | null; t: number }
/** What changed here and is not in the account yet, and when. */
export type Dirty = Record<string, number>

/** What to take from the account. A change made here that is still on its way stays, unless the account's is newer. */
export const take = (remote: Remote[], dirty: Dirty) => remote.filter((r) => !(r.key in dirty) || r.t > dirty[r.key]!)

const same = (v: { kind?: unknown; name?: unknown; date?: unknown; time?: unknown; amount?: unknown; repeat?: unknown }) =>
  JSON.stringify([v.kind, String(v.name).trim().toLowerCase(), v.date ?? '', v.time ?? '', v.amount ?? '', v.repeat ?? ''])

/**
 * The first time a device joins an account, both may already hold a board. Keeps everything from both, less what is
 * plainly on both and a second payday. What was paid or done on either stays so: `ticked` is the account's copy with that added.
 */
export function join(items: Items, remote: Remote[]): { drop: string[]; send: string[]; ticked: [string, Item][] } {
  const live = remote.filter((r) => r.v != null && r.key.startsWith('i_')), ids = new Set(live.map((r) => r.key.slice(2)))
  const theirs = new Map(live.flatMap((r): [string, Item][] => { try { return [[r.key.slice(2), JSON.parse(r.v!) as Item]] } catch { return [] } }))
  const seen = new Map([...theirs].map(([id, v]) => [same(v), id])), paid = [...theirs.values()].some((v) => v.kind === 'payday')
  const drop: string[] = [], send: string[] = [], ticked = new Map<string, Item>()
  for (const [id, v] of Object.entries(items)) {
    if (v.sample) continue
    const twin = ids.has(id) ? id : seen.get(same(v)), t = twin && (ticked.get(twin) ?? theirs.get(twin))
    if (twin && t && t.kind === v.kind && ((v.done && !t.done) || Object.keys(v.paid ?? {}).some((d) => !t.paid?.[d])))
      ticked.set(twin, { ...t, ...(v.done && { done: t.done ?? v.done }), ...(v.paid && { paid: { ...v.paid, ...t.paid } }) })
    if (ids.has(id)) continue
    if (seen.has(same(v)) || (paid && v.kind === 'payday')) drop.push(id)
    else send.push(id)
  }
  return { drop, send, ticked: [...ticked] }
}

/** The settings Firebase shows for a web app, pasted as they are, with or without the code around them. */
export function readConfig(text?: string): Record<string, string> | null {
  const c = Object.fromEntries([...(text ?? '').matchAll(/["']?\b(\w+)["']?\s*:\s*["']([^"'\n]+)["']/g)].map((m) => [m[1]!, m[2]!]))
  return c.apiKey && c.authDomain && c.projectId && c.appId ? c : null
}
