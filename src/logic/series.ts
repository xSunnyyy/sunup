import { plus } from './dates'
import { occ } from './repeat'
import type { Item } from './types'

type Change = [string, Item | null][]
const movePaid = (v: Item, from: string, to: string) => (v.paid?.[from] ? { [to]: v.paid[from] } : {})
/** Nothing in the series falls before this day. */
const first = (v: Item, on: string) => !occ({ ...v, date: v.date! }, v.date!, plus(on, -1)).length

/** Changes one occurrence of a repeating bill or event: it leaves the series and becomes one of its own. */
export const editOne = (id: string, old: Item, on: string, next: Item, newId: string): Change => [
  [id, { ...old, skip: [...(old.skip ?? []), on] }],
  [newId, { ...next, repeat: '', dom: null, days: undefined, skip: undefined, until: null, paid: old.paid && movePaid(old, on, next.date!) }],
]
/** Changes this and every later occurrence. Earlier ones, paid or overdue, keep what they were. */
export function editLater(id: string, old: Item, on: string, next: Item, newId: string): Change {
  const paid = old.paid && { ...Object.fromEntries(Object.entries(old.paid).filter(([d]) => d > on)), ...movePaid(old, on, next.date!) }
  const later = next.repeat ? { ...next, skip: old.skip?.filter((d) => d > on), paid } : { ...next, skip: undefined, until: null, paid }
  return first(old, on) ? [[id, later]] : [[id, { ...old, until: plus(on, -1) }], [newId, later]]
}
export const dropOne = (id: string, old: Item, on: string): Change => [[id, { ...old, skip: [...(old.skip ?? []), on] }]]
export const dropLater = (id: string, old: Item, on: string): Change => [[id, first(old, on) ? null : { ...old, until: plus(on, -1) }]]
