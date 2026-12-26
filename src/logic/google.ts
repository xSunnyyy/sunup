import { diff, nowIn, plus } from './dates'
import type { GEvent } from './types'

/** What apps-script/Code.gs sends for one event. Only the fields the board uses. */
export interface RawEvent {
  id: string
  summary?: string
  start: { date?: string; dateTime?: string }
  end?: { date?: string; dateTime?: string }
  status?: string
  eventType?: string
  transparency?: string
  location?: string
  htmlLink?: string
  join?: string
  declined?: boolean
}
export function norm(e: RawEvent, cal: string): GEvent | null {
  if (e.status === 'cancelled' || e.eventType === 'workingLocation' || e.declined) return null
  const o: GEvent = { id: `g:${cal}|${e.id}`, cal, name: e.summary?.trim() || 'Busy', date: '', link: e.htmlLink ?? '', place: e.location ?? '', join: e.join ?? '' }
  if (e.start.date) {
    o.date = e.start.date
    const last = e.end?.date ? plus(e.end.date, -1) : o.date // Google's end date is the morning after.
    if (last > o.date) o.last = last
    return o
  }
  if (!e.start.dateTime) return null
  if (e.transparency === 'transparent') o.free = true
  return rezone({ ...o, iso: [e.start.dateTime, e.end?.dateTime ?? e.start.dateTime] })
}
/** Puts an event at its day and time in the board's time zone. */
export function rezone(e: GEvent): GEvent {
  if (!e.iso) return e
  // Clock time, not elapsed time, so an event over a clock change still ends when its invitation says.
  const a = nowIn(new Date(e.iso[0])), b = nowIn(new Date(e.iso[1]))
  return { ...e, date: a.T, time: a.N, dur: Math.max(0.25, diff(b.T, a.T) * 24 + b.N - a.N) }
}
