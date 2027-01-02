import { cap, clock, diff, nowIn, plus, rel as relTo, span, usd as dollars } from './dates'
import { paidOn, paidPattern } from './payday'
import { hits, occ } from './repeat'
import { brief } from './links'
import { falling } from './weather'
import type { Feeds, GCal, Item, Items, Kind, Row, WeatherDay } from './types'

/** Something with a time, cut to the day it is shown on. */
export interface Timed {
  id: string
  kind: 'event' | 'task'
  name: string
  /** Where it starts and how long it runs on this day. */
  time: number
  dur: number
  /** The real start and end. The end passes 24 when it runs into the next day. */
  from: number
  until: number
  /** The day it began, which `cont` says was an earlier one. */
  on: string
  cont: boolean
  done?: string | null
  free?: boolean
}
export interface BillRow { b: Row; d: string; done: boolean; late?: boolean }
export interface Next { key: string; id: string; on?: string; set?: boolean; name: string; why: string; ok: 'Paid' | 'Done' }

const REP: Record<string, string> = {
  daily: ', every day', weekdays: ', every weekday', weekly: ', every week', biweekly: ', every 2 weeks',
  monthly: ', every month', semimonthly: ', 15th and last day', yearly: ', every year',
}
export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
/** How an item repeats, to end a sentence with. */
export function repeats({ repeat, days }: Pick<Item, 'repeat' | 'days'>): string {
  if (repeat !== 'days' || !days) return REP[repeat || ''] || ''
  const d = days.map((x) => (x + 6) % 7).sort(), names = d.map((x) => DAYS[(x + 1) % 7]!), run = d.length > 2 && d.at(-1)! - d[0]! === d.length - 1
  if (d.length === 7) return REP.daily!
  if (run && d.length === 5 && !d[0]) return REP.weekdays!
  return ', every ' + (run ? `${names[0]} to ${names.at(-1)}` : names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0])
}
export const LABEL: Record<Kind, string> = { event: 'Calendar', task: 'To do', bill: 'Bill', note: 'Note', payday: 'Payday', goal: 'Savings goal', link: 'Link' }

export function rough(w?: WeatherDay) {
  if (!w) return ''
  const o: string[] = []
  if (w.p >= 50) o.push(`${w.heavy ? 'heavy ' : ''}${w.type || 'rain'} likely`)
  if (w.gust >= 40) o.push(`gusts to ${w.gust} mph`)
  if (w.hi >= 92) o.push('very hot')
  if (w.lo <= 15) o.push('very cold')
  return o.join(', ')
}

export interface Facts { items: Items; G: GCal; feeds: Feeds; hide: Record<string, true>; T: string; N: number; hush?: boolean }
export type Board = ReturnType<typeof makeBoard>

/** Everything the page says, worked out from what is stored and what time it is. */
export function makeBoard({ items, G, feeds, hide, T, N, hush }: Facts) {
  const usd = (n: number) => (hush ? '$•••' : dollars(n))
  const rel = (s: string) => relTo(s, T)
  const rows = Object.entries(items).map(([id, v]) => ({ id, ...v }))
  const all = (k: Kind) => rows.filter((v): v is Row => v.kind === k && !!v.date)
  const events = all('event'), taskRows = all('task'), bills = all('bill'), payday = all('payday')[0]
  const goals = rows.filter((v) => v.kind === 'goal').sort((a, b) => (a.at || 0) - (b.at || 0))
  const links = rows.filter((v) => v.kind === 'link').sort((a, b) => (a.at || 0) - (b.at || 0))
  const notes = rows.filter((v) => v.kind === 'note').sort((a, b) => (b.at || 0) - (a.at || 0))

  const gday = (s: string) => {
    const seen = new Set<string>()
    return G.ev.filter((e) => {
      if (hide[e.cal] || s < e.date || s > lastDay(e)) return false
      // An imported copy has the same title, date and start.
      const k = `${e.name.trim().toLowerCase()}|${e.date}|${e.time}`
      return !seen.has(k) && !!seen.add(k)
    })
  }
  const lastDay = (e: { date: string; last?: string | null; time?: number | null; dur?: number | null }) =>
    e.time == null ? e.last || e.date : plus(e.date, Math.ceil((e.time + (e.dur || 1)) / 24 - 1e-6) - 1)

  /** The parts of a timed thing that land on day s. `on` says whether it starts on a given day. */
  function cut(e: { id: string; name: string; time?: number | null; dur?: number | null; done?: string | null; free?: boolean }, kind: Timed['kind'], s: string, on: (d: string) => boolean): Timed[] {
    if (e.time == null) return []
    const until = e.time + (e.dur || (kind === 'task' ? 0.5 : 1)), out: Timed[] = []
    for (let k = 0; k * 24 < until - 1e-6; k++) {
      if (!on(plus(s, -k))) continue
      const time = k ? 0 : e.time
      out.push({ id: e.id, kind, name: e.name, done: e.done, free: e.free, time, dur: Math.min(24, until - k * 24) - time, from: e.time, until: until - k * 24, cont: k > 0, on: plus(s, -k) })
    }
    return out
  }
  const memo = new Map<string, Timed[]>()
  function timed(s: string): Timed[] {
    let r = memo.get(s)
    if (!r) memo.set(s, r = [
      ...events.flatMap((e) => cut(e, 'event', s, (d) => hits(e, d))),
      ...gday(s).flatMap((e) => cut(e, 'event', s, (d) => d === e.date)),
      ...taskRows.flatMap((t) => cut(t, 'task', s, (d) => t.date === d || (!!t.repeat && d > T && hits(t, d)))),
    ].sort((a, b) => a.time - b.time || b.dur - a.dur))
    return r
  }
  const whole = (s: string) => [
    ...events.flatMap((e) => {
      if (e.time != null) return []
      for (let i = 0, n = diff(e.last || e.date, e.date); i <= n; i++) if (hits(e, plus(s, -i))) return [{ ...e, on: plus(s, -i) }]
      return []
    }),
    ...gday(s).filter((e) => e.time == null).map((e) => ({ ...e, on: e.date })),
  ].map(({ id, name, on }) => ({ id, name, on }))

  /** Free stretches between two times on a day. */
  function gaps(s: string, from: number, to: number) {
    const o: [number, number][] = []
    let c = from
    for (const e of timed(s)) {
      if (e.free) continue
      if (e.time - c >= 0.5) o.push([c, Math.min(e.time, to)])
      c = Math.max(c, e.time + e.dur)
      if (c >= to) break
    }
    if (to - c >= 0.5) o.push([c, to])
    return o
  }
  /** The next free stretch at least d long, between 8 am and 9 pm. */
  function slot(d: number): [string, number] {
    for (let i = 0; i < 14; i++) {
      const s = plus(T, i), g = gaps(s, i ? 8 : Math.max(8, quarter(N)), 21).find((x) => x[1] - x[0] >= d)
      if (g) return [s, g[0]]
    }
    return [plus(T, 1), 9]
  }

  function sortMoney() {
    let end: string | null = null
    if (payday) for (let i = 1; i <= 62 && !end; i++) if (paidOn(payday, plus(T, i))) end = plus(T, i)
    const stop = end || plus(T, 15), now: BillRow[] = [], after: BillRow[] = []
    for (const b of bills) {
      const paid = b.paid || {}
      // Autopay is settled once its date passes. Anything else stays overdue until it is marked, however old.
      for (const d of occ(b, b.auto ? T : b.date, plus(stop, 31))) {
        const done = !!paid[d]
        if (d < T) { if (!done || paid[d] === T) now.push({ b, d, done, late: !done }) }
        else (d < stop ? now : after).push({ b, d, done })
      }
    }
    const by = (x: BillRow, y: BillRow) => (x.d < y.d ? -1 : x.d > y.d ? 1 : 0)
    now.sort(by)
    after.sort(by)
    const un = now.filter((r) => !r.done)
    const counted: Item[] = [], first = T.slice(0, 7) + '-01', month: Item[] = []
    // This month's bills, and older ones paid this month. Not one that was paid before the month began.
    for (const b of bills) for (const d of occ(b, b.auto ? first : b.date, T.slice(0, 7) + '-31')) if ((b.paid?.[d] ?? (d >= first ? d : '')) >= first) month.push(b)
    let left: number | null = null, last: string | null = null
    if (payday) for (let i = 0; i < 62 && !last; i++) if (paidPattern(payday, plus(T, -i))) last = plus(T, -i)
    if (payday && end && payday.amount != null) {
      const start = last ?? T
      left = payday.amount
      for (const b of bills) for (const d of occ(b, b.auto ? start : b.date, plus(end, -1)))
        // An older bill comes out of the paycheck it was paid from.
        if (d >= start || (b.paid?.[d] ?? T) >= start) { left -= b.amount || 0; counted.push(b) }
      left = cents(left)
    }
    return { end, last, left, counted, month, rows: now, after, un, sum: cents(un.reduce((t, r) => t + (r.b.amount || 0), 0)), blank: un.filter((r) => r.b.amount == null).length }
  }
  const money = sortMoney()

  const sorted = [...taskRows].sort((x, y) => (x.done ? 1 : 0) - (y.done ? 1 : 0) || (x.date < y.date ? -1 : x.date > y.date ? 1 : (x.time ?? 99) - (y.time ?? 99)) || (y.at || 0) - (x.at || 0))
  const tasks = { now: sorted.filter((t) => (t.done ? t.done === T : t.date <= T)), later: sorted.filter((t) => !t.done && t.date > T) }

  // ---- weather and homelab
  const W = (s: string) => feeds.weather?.days[s]
  function weather(s: string, withTomorrow = false) {
    const w = W(s)
    if (!w) return ''
    const r = rough(w), n = withTomorrow && rough(W(plus(s, 1)))
    return `${Math.round(w.hi)}° / ${Math.round(w.lo)}°${r ? ', ' + r : ''}${!r && n ? `. Tomorrow: ${n}` : ''}`
  }

  /** The first event that day with rain or snow likely over it. */
  function wet(s: string) {
    const h = feeds.weather?.hours?.[s]
    if (h) for (const e of timed(s)) {
      if (e.kind !== 'event') continue
      for (let i = Math.floor(e.time); i < e.time + e.dur; i++)
        if ((s > T || (s === T && i + 1 > N && e.time + e.dur > N)) && (h.p[i] ?? 0) >= 50)
          return `${cap(falling(h.c[i] ?? 0))} likely at ${clock(Math.max(i, e.time))}, during ${e.name}`
    }
    return ''
  }

  /** Nothing when all is well. */
  function homelab() {
    const h = feeds.homelab
    if (!h) return ''
    const since = (iso: string) => { const t = nowIn(new Date(iso)); return (t.T === T ? '' : rel(t.T) + ' at ') + clock(t.N) }
    if (h.lost && h.lost.times > 1) return `Homelab unreachable since ${since(h.lost.since)}`
    if (h.failed && Date.now() - +new Date(h.updated) > 36e5) return `Homelab not checked since ${since(h.updated)}`
    return h.down.length ? 'Homelab down: ' + h.down.join(', ') : ''
  }

  // ---- the sentence and the one next thing
  function say(box: boolean) {
    if (!rows.length && !G.at) return box ? 'Type whatever is on your mind. It will find its place.' : 'Nothing here yet. Press an hour or a day to add something.'
    const ev = timed(T).filter((e) => !e.done), on = ev.find((e) => e.time <= N && e.time + e.dur > N), nx = ev.find((e) => e.time > N)
    const o: string[] = []
    if (on) o.push(`${on.name} until ${clock(on.until)}.`)
    else if (nx) o.push(nx.time - N < 0.75 ? minutes(nx.name, nx.time) : `You’re free until ${clock(nx.time)}, then ${nx.name}.`)
    else if (N >= 17) {
      const t = timed(plus(T, 1)).find((e) => !e.cont)
      return t ? `Nothing else today. Tomorrow starts with ${t.name} at ${clock(t.time)}.` : 'Nothing else today, and tomorrow is clear.'
    } else o.push(timed(T).length ? 'Nothing else on the calendar today.' : 'Nothing on the calendar today.')
    const late = money.un.filter((r) => r.late)
    if (late.length) o.push(late.length > 1 ? `${late.length} bills are overdue.` : `${late[0]!.b.name} is overdue.`)
    else if (money.sum && money.end) {
      const n = money.un.length
      o.push(hush ? `${n} bill${n > 1 ? 's are' : ' is'} due before payday.` : `${usd(money.sum)} is due before payday.`)
    }
    return o.join(' ')
  }
  /** The same, for the budget. */
  function sayMoney() {
    const late = money.un.filter((r) => r.late), till = money.end ? 'before payday' : 'in the next two weeks'
    if (late.length) return late.length > 1 ? `${late.length} bills are overdue.` : `${late[0]!.b.name} is overdue.`
    if (money.sum) return hush ? `${money.un.length} bill${money.un.length > 1 ? 's are' : ' is'} due ${till}.` : `${usd(money.sum)} is due ${till}.`
    return money.un.length ? `${money.un.length} bill${money.un.length > 1 ? 's are' : ' is'} due ${till}.` : money.rows.length ? `Every bill due ${till} is paid.` : `No bills are due ${till}.`
  }
  function minutes(name: string, time: number) {
    const m = Math.max(1, Math.round((time - N) * 60))
    return `${name} at ${clock(time)}, in ${m} minute${m > 1 ? 's' : ''}.`
  }
  const lateBy = (d: string) => `${-diff(d, T)} day${diff(d, T) < -1 ? 's' : ''} overdue`

  function nexts(): Next[] {
    const c: Next[] = []
    for (const r of money.un) if (r.late || (r.d === T && !r.b.auto))
      c.push({ key: 'b:' + r.b.id + r.d, id: r.b.id, on: r.d, name: 'Pay ' + r.b.name, why: (r.b.amount != null && !hush ? usd(r.b.amount) + ', ' : '') + (r.late ? lateBy(r.d) : 'due today'), ok: 'Paid' })
    const g = gaps(T, quarter(N), 24)[0], free = g && g[0] - N < 0.3 ? g[1] - g[0] : 0
    for (const t of tasks.now) if (!t.done && (t.time == null || t.date < T || t.time <= N + 0.25)) {
      const set = t.time != null && t.date === T
      c.push({ key: 't:' + t.id, id: t.id, set, name: t.name, ok: 'Done',
        why: t.date < T ? 'left over from ' + rel(t.date) : set ? 'planned for ' + clock(t.time!) : free >= 0.5 && free < 8 ? `you have ${span(Math.floor(free * 4) / 4)} free` : 'on today’s list' })
    }
    return c
  }

  // ---- what the box says about a line
  function where(p: Item) {
    const r = repeats(p), at = p.time != null ? ' at ' + clock(p.time) : ''
    if (p.kind === 'note' || !p.date) return 'Goes to notes'
    if (p.kind === 'task') return 'To do ' + rel(p.date) + at + r
    if (p.kind === 'payday') return `Payday ${rel(p.date)}${r}`
    if (p.kind === 'bill') return `Bill due ${rel(p.date)}${p.amount != null ? ', ' + dollars(p.amount) : ''}${r}`
    return `${cap(rel(p.date))}${p.last ? ' to ' + rel(p.last) : ''}${at || ', all day'}${r}`
  }
  function clash(p: Item) {
    if (p.time == null || !p.date) return ''
    for (let k = 0; k <= 1; k++) for (const mine of cut({ id: '', ...p }, 'event', plus(p.date, k), (d) => d === p.date)) {
      const e = timed(plus(p.date, k)).find((e) => e.time < mine.time + mine.dur && e.time + e.dur > mine.time)
      if (e) return `, overlaps ${e.name}`
    }
    return ''
  }

  function search(q: string) {
    const w = q.toLowerCase().split(/\s+/).filter(Boolean)
    if (!w.length) return null
    const seen = new Set<string>(), far = (x: { date?: string }) => (x.date ? Math.abs(diff(x.date, T)) : 5)
    return [...rows, ...G.ev.map((e) => ({ ...e, kind: 'event' as const, done: null }))]
      .filter((x) => w.every((k) => (x.name + ' ' + ('place' in x ? x.place ?? '' : '')).toLowerCase().includes(k)))
      .filter((x) => { const k = [x.kind, x.name, x.date, x.time].join('|'); return !seen.has(k) && !!seen.add(k) })
      .sort((a, b) => far(a) - far(b)).slice(0, 30)
  }

  return {
    T, N, rel, notes, goals, links, timed, whole, gaps, slot, money, tasks, weather, wet, /** `box` says whether the brain dump is on the page. */ say: (box = true) => brief(say(box)), sayMoney: () => brief(sayMoney()), usd, hush: !!hush, nexts, where, clash, search, lateBy, payday,
    rough: (s: string) => rough(W(s)),
    billsOn: (s: string) => bills.filter((b) => hits(b, s) && !b.paid?.[s]),
    /** The occurrence of a repeating bill or event that an edit is about when none was picked: the next, or else the last. */
    comingUp: (id: string) => { const b = [...bills, ...events].find((x) => x.id === id); return b?.repeat ? occ(b, T, plus(T, 400))[0] ?? occ(b, b.date, T).at(-1) ?? b.date : undefined },
    isPayday: (s: string) => !!payday && paidOn(payday, s),
    /** Untimed to-dos on a day. */
    loose: (s: string) => taskRows.filter((t) => (t.date === s || (!!t.repeat && s > T && hits(t, s))) && !t.done && t.time == null),
    homelab: homelab(),
    sample: rows.some((v) => v.sample) || !!G.sample || !!feeds.sample,
  }
}
/** Adding decimals drifts, and a drift below zero would read as short. */
const cents = (n: number) => Math.round(n * 100) / 100 || 0
/** Up to the next quarter hour. */
export const quarter = (h: number) => Math.ceil(h * 4 - 0.01) / 4
