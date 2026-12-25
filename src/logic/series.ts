import { plus } from './dates'
import type { Item } from './types'

type Change = [string, Item | null][]
const movePaid = (v: Item, from: string, to: string) => (v.paid?.[from] ? { [to]: v.paid[from] } : {})

/** Changes one occurrence of a repeating bill: it leaves the series and becomes a bill of its own. */
export const editOne = (id: string, old: Item, on: string, next: Item, newId: string): Change => [
  [id, { ...old, skip: [...(old.skip ?? []), on] }],
  [newId, { ...next, repeat: '', dom: null, skip: undefined, until: null, paid: movePaid(old, on, next.date!) }],
]
/** Changes this and every later occurrence. Earlier ones, paid or overdue, keep what they were. */
export function editLater(id: string, old: Item, on: string, next: Item, newId: string): Change {
  const paid = { ...Object.fromEntries(Object.entries(old.paid ?? {}).filter(([d]) => d > on)), ...movePaid(old, on, next.date!) }
  const later = next.repeat ? { ...next, skip: old.skip?.filter((d) => d > on), paid } : { ...next, skip: undefined, until: null, paid }
  return on === old.date ? [[id, later]] : [[id, { ...old, until: plus(on, -1) }], [newId, later]]
}
export const dropOne = (id: string, old: Item, on: string): Change => [[id, { ...old, skip: [...(old.skip ?? []), on] }]]
export const dropLater = (id: string, old: Item, on: string): Change => [[id, on === old.date ? null : { ...old, until: plus(on, -1) }]]
