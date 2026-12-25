import { D, daysIn, diff, plus } from './dates'
import type { Item } from './types'

export type Rule = Pick<Item, 'repeat' | 'dom' | 'days' | 'anchor' | 'skip' | 'until'> & { date: string }

/** The repeat pattern alone, ignoring where it starts. */
export function fits(it: Rule, s: string): boolean {
  const start = it.anchor || it.date, a = D(start), b = D(s), n = diff(s, start)
  const last = daysIn(b.getUTCFullYear(), b.getUTCMonth()), day = b.getUTCDate()
  switch (it.repeat) {
    case 'daily': return true
    case 'weekdays': return b.getUTCDay() % 6 > 0
    case 'days': return !!it.days?.includes(b.getUTCDay())
    case 'weekly': return n % 7 === 0
    case 'biweekly': return n % 14 === 0
    case 'monthly': return day === Math.min(it.dom || a.getUTCDate(), last)
    case 'semimonthly': return day === 15 || day === last
    case 'yearly': return b.getUTCMonth() === a.getUTCMonth() && day === Math.min(a.getUTCDate(), last)
  }
  return false
}
/** Does this item fall on this day? */
export const hits = (it: Rule, s: string) =>
  !!it.date && s >= it.date && !(it.until && s > it.until) && !it.skip?.includes(s) && (s === it.date || fits(it, s))

/** The first day after `after` that fits the pattern. */
export function nextOf(it: Rule, after: string): string | null {
  for (let i = 1; i < 800; i++) {
    const s = plus(after, i)
    if (fits(it, s)) return s
  }
  return null
}
export function occ(it: Rule, from: string, to: string): string[] {
  const out: string[] = []
  // A one-off has a single day, so an old unpaid one costs nothing to look up.
  if (!it.repeat) return it.date && it.date >= from && it.date <= to ? [it.date] : out
  for (let s = from < it.date ? it.date : from; s <= to; s = plus(s, 1)) if (hits(it, s)) out.push(s)
  return out
}
