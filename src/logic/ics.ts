// Reads an .ics file, as Outlook, Google and Apple save them. Only what the board shows is kept.
import { D, daysIn, diff, isZone, pad, plus, reader, ymd, zoneNow } from './dates'
import { norm } from './google'
import type { GEvent } from './types'

interface Prop { value: string; params: Record<string, string> }
interface Part { name: string; props: Record<string, Prop[]>; parts: Part[] }
/** A day, with a clock time in ms after midnight when it is not all day. */
interface When { day: string; ms: number | null; zone: string | null }

const LINE = /^([\w-]+)((?:;[\w-]+=(?:"[^"]*"|[^":;]*))*):(.*)$/
function read(text: string): Part {
  const root: Part = { name: '', props: {}, parts: [] }, open = [root]
  for (const line of text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)) {
    const m = LINE.exec(line), top = open.at(-1)!
    if (!m) continue
    const name = m[1]!.toUpperCase()
    if (name === 'BEGIN') {
      const part: Part = { name: m[3]!.trim().toUpperCase(), props: {}, parts: [] }
      top.parts.push(part)
      open.push(part)
    } else if (name === 'END') { if (open.length > 1) open.pop() } else {
      const params = Object.fromEntries([...m[2]!.matchAll(/;([\w-]+)=("[^"]*"|[^;]*)/g)].map((p) => [p[1]!.toUpperCase(), p[2]!.replace(/"/g, '')]))
      ;(Object.hasOwn(top.props, name) ? top.props[name]! : (top.props[name] = [])).push({ value: m[3]!, params })
    }
  }
  return root
}
const get = (p: Part, name: string) => p.props[name]?.[0]
const words = (p?: Prop) => (p?.value ?? '').replace(/\\(n|.)/gi, (_, c: string) => (/n/i.test(c) ? '\n' : c)).trim()

function when(value: string, tzid?: string): When | null {
  const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?$/.exec(value.trim())
  if (!m) return null
  const day = `${m[1]}-${m[2]}-${m[3]}`
  if (ymd(D(day)) !== day) return null
  return { day, ms: m[4] ? (+m[4] * 60 + +m[5]!) * 6e4 : null, zone: m[7] ? 'UTC' : tzid ?? null }
}

// ---- repeats
const WEEK = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']
const nums = (s?: string) => (s ? s.split(',').map(Number).filter(Number.isInteger) : [])
const rule = (s: string) => Object.fromEntries(s.toUpperCase().split(';').map((x) => x.split('=') as [string, string]))
/** The days a rule lands on, from its start to `to`, before its UNTIL and exceptions are applied. */
export function repeats(start: string, text: string, to: string): string[] {
  const r = rule(text), every = Math.max(1, +r.INTERVAL! || 1), max = +r.COUNT! || Infinity, a = D(start)
  const by = (r.BYDAY ?? '').split(',').flatMap((x) => { const m = /^([+-]?\d+)?(SU|MO|TU|WE|TH|FR|SA)$/.exec(x); return m ? [{ n: +(m[1] ?? 0), d: WEEK.indexOf(m[2]!) }] : [] })
  const months = nums(r.BYMONTH), mdays = nums(r.BYMONTHDAY), pos = nums(r.BYSETPOS), out: string[] = []
  const inMonth = (y: number, m0: number) => {
    const len = daysIn(y, m0), first = new Date(Date.UTC(y, m0, 1)).getUTCDay()
    return Array.from({ length: len }, (_, i) => i + 1).filter((d) =>
      (mdays.length ? mdays.some((x) => (x < 0 ? len + 1 + x : x) === d) : by.length || d === a.getUTCDate())
      && (!by.length || by.some((b) => b.d === (first + d - 1) % 7 && (!b.n || (b.n > 0 ? Math.ceil(d / 7) === b.n : Math.ceil((len - d + 1) / 7) === -b.n)))),
    ).map((d) => `${y}-${pad(m0 + 1)}-${pad(d)}`)
  }
  const monday = Math.max(0, WEEK.indexOf(r.WKST ?? 'MO')), week = plus(start, -((a.getUTCDay() - monday + 7) % 7))
  for (let i = 0; i < 5e4 && out.length < max; i++) {
    let days: string[], from: string
    const month = a.getUTCMonth() + i * every, y = a.getUTCFullYear()
    if (r.FREQ === 'DAILY') {
      from = plus(start, i * every)
      const d = D(from)
      days = (!by.length || by.some((b) => b.d === d.getUTCDay())) && (!mdays.length || mdays.includes(d.getUTCDate())) ? [from] : []
    } else if (r.FREQ === 'WEEKLY') {
      from = plus(week, i * every * 7)
      const on = by.length ? by.map((b) => b.d) : [a.getUTCDay()]
      days = Array.from({ length: 7 }, (_, k) => plus(from, k)).filter((s) => on.includes(D(s).getUTCDay()))
    } else if (r.FREQ === 'MONTHLY') {
      from = `${y + Math.floor(month / 12)}-${pad(month % 12 + 1)}-01`
      days = inMonth(y + Math.floor(month / 12), month % 12)
    } else if (r.FREQ === 'YEARLY') {
      from = `${y + i * every}-01-01`
      days = (months.length ? [...months].sort((p, q) => p - q) : mdays.length ? WEEK.concat(WEEK).slice(0, 12).map((_, k) => k + 1) : [a.getUTCMonth() + 1]).flatMap((m) => inMonth(y + i * every, m - 1))
    } else return [start] // Hourly and finer are not for a calendar.
    if (from > to) break
    if (months.length) days = days.filter((s) => months.includes(+s.slice(5, 7)))
    if (pos.length) days = days.filter((_, k) => pos.includes(k + 1) || pos.includes(k - days.length))
    for (const s of days) if (s >= start && s <= to && out.length < max) out.push(s)
  }
  return out
}

// ---- time zones
const wall = (day: string, ms: number) => +D(day) - 432e5 + ms
const readers = new Map<string, Intl.DateTimeFormat>()
/** How far a named zone is ahead of UTC at a moment. */
function ahead(zone: string, at: number) {
  if (!readers.has(zone)) readers.set(zone, reader(zone))
  const p = Object.fromEntries(readers.get(zone)!.formatToParts(at).map((x) => [x.type, x.value]))
  return wall(`${p.year}-${p.month}-${p.day}`, (+p.hour! * 60 + +p.minute!) * 6e4) - Math.floor(at / 6e4) * 6e4
}
const offset = (s = '') => { const m = /^([+-])(\d\d)(\d\d)/.exec(s.trim()); return m ? (m[1] === '-' ? -1 : 1) * (+m[2]! * 60 + +m[3]!) * 6e4 : 0 }

/** Turns a clock time into a moment. Outlook names zones its own way, so the rules it writes in the file are used for those. */
function clocks(zones: Part[]) {
  const own = new Map(zones.map((z) => [words(get(z, 'TZID')), z.parts.map((p) => {
    const at = when(get(p, 'DTSTART')?.value ?? ''), r = get(p, 'RRULE')?.value, seen = new Map<number, string[]>()
    return { to: offset(get(p, 'TZOFFSETTO')?.value), from: offset(get(p, 'TZOFFSETFROM')?.value), ms: at?.ms ?? 0, start: at?.day ?? '1970-01-01',
      /** The changes to this offset in a year. */
      on(y: number) {
        if (!at) return []
        if (!r) return [at.day]
        const until = rule(r).UNTIL?.slice(0, 8)
        // Outlook starts its rules in 1601. A yearly rule can start from any year.
        if (!seen.has(y)) seen.set(y, y < +at.day.slice(0, 4) ? [] : repeats(`${y}-01-01`, r.replace(/;?COUNT=\d+/i, '') + (/BYMONTH=/i.test(r) ? '' : `;BYMONTH=${+at.day.slice(5, 7)}`) + (/BYDAY|BYMONTHDAY/i.test(r) ? '' : `;BYMONTHDAY=${+at.day.slice(8)}`), `${y}-12-31`))
        return seen.get(y)!.filter((s) => s >= at.day && !(until && s.replace(/-/g, '') > until))
      } }
  })] as const))
  let unsure = false
  return {
    unsure: () => unsure,
    moment(w: When): number {
      const local = wall(w.day, w.ms ?? 0)
      let zone = w.zone == null ? zoneNow() : /(^|\/)utc$/i.test(w.zone) ? 'UTC' : w.zone
      if (!isZone(zone)) {
        const rules = own.get(zone)
        if (rules?.length) {
          const y = +w.day.slice(0, 4), turns = rules.flatMap((r) => [...r.on(y - 1), ...r.on(y)].map((s) => ({ at: wall(s, r.ms), to: r.to })))
          const last = turns.filter((t) => t.at <= local).sort((a, b) => b.at - a.at)[0]
          return local - (last?.to ?? rules[0]!.from)
        }
        unsure = true
        zone = zoneNow()
      }
      const guess = local - ahead(zone, local)
      return local - ahead(zone, guess)
    },
  }
}

const length = (s: string) => {
  const m = /^\+?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/.exec(s.trim())
  return m ? (((+(m[1] ?? 0) * 7 + +(m[2] ?? 0)) * 24 + +(m[3] ?? 0)) * 60 + +(m[4] ?? 0)) * 6e4 : 0
}
const CALL = /https:\/\/(?:teams\.(?:microsoft|live)\.com\/(?:l\/meetup-join|meet)|[\w.-]*zoom\.us\/[jw]|meet\.google\.com|[\w.-]*webex\.com)\/[^\s<>"\\]+/i

/**
 * The events between two days, with repeats written out. `unsure` means that some times were in a zone nobody could
 * name, and were read as the board's. Throws when this is not a calendar file.
 */
export function readIcs(text: string, cal: string, from: string, to: string): { ev: GEvent[]; unsure: boolean } {
  const cals = read(text.replace(/^\uFEFF/, '')).parts.filter((p) => p.name === 'VCALENDAR')
  if (!cals.length) throw new Error('not a calendar')
  const parts = cals.flatMap((c) => c.parts), { moment, unsure } = clocks(parts.filter((p) => p.name === 'VTIMEZONE')), out = new Map<string, GEvent>()
  const at = (p: Prop) => p.value.split(',').flatMap((v) => when(v, p.params.TZID) ?? [])
  // An all-day exception to a timed event means that whole day.
  const key = (w: When) => (w.ms == null ? w.day : `${moment(w)}`)
  const all = parts.filter((p) => p.name === 'VEVENT').map((p) => ({ p, uid: get(p, 'UID')?.value.trim() || JSON.stringify([get(p, 'SUMMARY'), get(p, 'DTSTART')]), moved: get(p, 'RECURRENCE-ID') }))
  const changed = new Map<string, Set<string>>()
  for (const { uid, moved } of all) if (moved) for (const w of at(moved)) changed.set(uid, (changed.get(uid) ?? new Set()).add(key(w)))

  for (const { p, uid, moved } of all) {
    const a = get(p, 'DTSTART'), start = a && at(a)[0], b = get(p, 'DTEND'), end = b && at(b)[0]
    if (!start) continue
    const midnights = start.ms === 0 && (!end || end.ms === 0) && /^true$/i.test(get(p, 'X-MICROSOFT-CDO-ALLDAYEVENT')?.value.trim() ?? '')
    const allDay = start.ms == null || midnights
    const span = end ? (allDay ? diff(end.day, start.day) * 864e5 : moment(end) - moment(start)) : length(get(p, 'DURATION')?.value ?? '')
    const free = /^transparent$/i.test(get(p, 'TRANSP')?.value.trim() ?? '') || /^free$/i.test(get(p, 'X-MICROSOFT-CDO-BUSYSTATUS')?.value.trim() ?? '')
    const place = words(get(p, 'LOCATION')), join = [get(p, 'X-MICROSOFT-SKYPETEAMSMEETINGURL'), get(p, 'X-GOOGLE-CONFERENCE'), get(p, 'URL')].map((x) => CALL.exec(words(x))?.[0]).find(Boolean)
      ?? CALL.exec(place)?.[0] ?? CALL.exec(words(get(p, 'DESCRIPTION')))?.[0]
    const r = moved ? undefined : get(p, 'RRULE')?.value, limit = r ? rule(r).UNTIL : undefined, until = limit ? when(limit) : null
    const skip = new Set([...(moved ? [] : changed.get(uid) ?? []), ...(p.props.EXDATE ?? []).flatMap(at).map(key)])
    const days = Math.max(1, Math.round(span / 864e5)), reach = plus(from, -Math.ceil(span / 864e5) - 1)
    for (const day of r ? repeats(start.day, r, plus(to, 1)) : [start.day]) {
      if (day < reach || day > plus(to, 1)) continue
      const w = { ...start, day }, ms = allDay ? 0 : moment(w)
      if (until && (until.ms == null || allDay ? day > until.day : ms > moment(until))) break
      if (skip.has(day) || (!allDay && skip.has(`${ms}`)) || (midnights && skip.has(key(w)))) continue
      const e = norm({
        id: `${uid}@${allDay ? day : ms}`, summary: words(get(p, 'SUMMARY')), status: get(p, 'STATUS')?.value.trim().toLowerCase(), location: place, join,
        transparency: free ? 'transparent' : undefined,
        start: allDay ? { date: day } : { dateTime: new Date(ms).toISOString() },
        end: allDay ? { date: plus(day, days) } : { dateTime: new Date(ms + Math.max(0, span)).toISOString() },
      }, cal)
      // The last copy wins, as in a file that holds an invitation and its update.
      if (e && e.date <= to && (e.last ?? plus(e.date, Math.floor(((e.time ?? 0) + (e.dur ?? 0)) / 24))) >= from) out.set(e.id, e)
    }
  }
  return { ev: [...out.values()], unsure: unsure() }
}
