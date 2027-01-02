import { useRef, useState, type KeyboardEvent } from 'react'
import { useApp, useHue, useMedia } from '../app'
import { D, daysIn, diff, fmt, pad, plus } from '../logic/dates'
import { brief } from '../logic/links'
import { MKT } from '../logic/market'
import { local, useStore } from '../store'
import { Icon } from './Day'
import { Week } from './Week'

const STEP: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
const KEY = { event: 'Event', task: 'To do', bill: 'Bill due', payday: 'Payday', market: 'Market day', weather: 'Bad weather' } as const
type Mark = keyof typeof KEY
type View = 'day' | 'week' | 'month'
export const Sign = ({ is }: { is: Mark }) => is === 'payday' || is === 'market' || is === 'weather' ? <Icon is={is} size={13} bold={2.6} /> : <u className={is} />

/** What is on a day, and how to say it. */
export function useDays() {
  const { b } = useApp(), { T } = b
  return (s: string) => {
    const timed = b.timed(s).filter((e) => !e.cont), loose = b.loose(s), tasks = timed.filter((e) => e.kind === 'task'), todo = loose.length + tasks.length, bills = b.billsOn(s), due = bills.length
    const events = timed.length - tasks.length + b.whole(s).length, rough = b.rough(s)
    const signs: Mark[] = [...(b.isPayday(s) ? ['payday' as const] : []), ...(MKT[s] ? ['market' as const] : []), ...(rough ? ['weather' as const] : [])]
    const says = [fmt(s, { weekday: 'long', month: 'long', day: 'numeric' }), s === T && 'today', events && `${events} event${events > 1 ? 's' : ''}`, todo && `${todo} to-do${todo > 1 ? 's' : ''}`, due && `${due} bill${due > 1 ? 's' : ''} due`, b.isPayday(s) && 'Payday', MKT[s], rough].filter(Boolean).join(', ')
    return { timed, loose, tasks, todo, bills, due, events, signs, says }
  }
}

/** The calendar: one day or a few by the hour, or the month. */
export function Month() {
  const { b, small, sel, show, open } = useApp(), { cal } = useStore(), { T } = b, box = useRef<HTMLElement>(null), look = useDays(), hue = useHue(), phone = useMedia('(max-width:759px)')
  const [view, setView] = useState<View>(() => local.get<View>('view', small ? 'month' : 'week'))
  // Leafing to another month lasts until a day is picked.
  const [leaf, setLeaf] = useState<{ sel: string; m: string } | null>(null)
  const m = leaf?.sel === sel ? leaf.m : sel.slice(0, 7), first = m + '-01', at = D(first)
  const n = daysIn(at.getUTCFullYear(), at.getUTCMonth()), lead = at.getUTCDay()
  const days = Array.from({ length: Math.ceil((lead + n) / 7) * 7 }, (_, i) => plus(first, i - lead))
  // A phone has room for three days by the hour. They are counted from today, so that picking one does not move them.
  const from = (by: number) => plus(sel, by === 7 ? -D(sel).getUTCDay() : -(((diff(sel, T) % by) + by) % by)), run = (by: number) => Array.from({ length: by }, (_, i) => plus(from(by), i))
  const some = phone ? 3 : 7, week = run(7), cols = view === 'day' ? [sel] : run(some)
  const turn = (by: number) => {
    if (view !== 'month') return show(plus(sel, by * cols.length))
    const d = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + by, 1))
    setLeaf({ sel, m: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}` })
  }
  const key = (e: KeyboardEvent, s: string) => {
    const by = STEP[e.key]
    if (!by) return
    e.preventDefault()
    show(plus(s, by))
    requestAnimationFrame(() => box.current?.querySelector<HTMLElement>(':is(.grid,.strip) [tabindex="0"]')?.focus())
  }
  const pick = (v: View) => { local.set('view', v); setView(v); setLeaf(null) }
  const used = new Set<Mark>(), unit = view === 'month' ? 'month' : view === 'day' ? 'day in the calendar' : phone ? 'three days' : 'week'
  const long = (s: string, year = false) => fmt(s, { month: 'long', day: 'numeric', ...(year && { year: 'numeric' }) }), last = cols.at(-1)!
  const title = view === 'month' ? fmt(first, { month: 'long', year: 'numeric' }) : view === 'day' ? fmt(sel, { weekday: small ? 'short' : 'long', month: 'long', day: 'numeric' }) : cols[0]!.slice(0, 7) === last.slice(0, 7) ? `${long(cols[0]!)} to ${D(last).getUTCDate()}` : `${long(cols[0]!)} to ${long(last)}`
  return (
    <section id="month" className={view} aria-label="Calendar" ref={box}>
      <div className="nav">
        <h2>{title}</h2>
        <button className="ar" aria-label={`Previous ${unit}`} onClick={() => turn(-1)} />
        <button className="ar n" aria-label={`Next ${unit}`} onClick={() => turn(1)} />
        {(sel !== T || (view === 'month' && m !== T.slice(0, 7))) && <button className="lk" onClick={() => { show(T); setLeaf(null) }}>Today</button>}
        <span className="end">
          {cal.cals.length > 0 && <button className="lk cals" onClick={() => open({ is: 'cals' })}>Calendars</button>}
          <span className="seg" role="group" aria-label="Show">{([['day', 'Day'], ['week', phone ? '3 days' : 'Week'], ['month', 'Month']] as [View, string][]).map(([v, t]) => <button key={v} aria-pressed={v === view} onClick={() => pick(v)}>{t}</button>)}</span>
        </span>
      </div>
      {view !== 'month' ? <Week days={cols} pick={(s) => { show(s); open({ is: 'day' }) }} strip={view === 'day' ? week : cols} onKey={key} /> : <>
        <div className="dow" aria-hidden="true">{days.slice(0, 7).map((s) => <span key={s}>{fmt(s, { weekday: 'short' })}</span>)}</div>
        <div className="grid">
          {days.map((s) => {
            const { timed, loose, tasks, todo, bills, due, events, signs, says } = look(s)
            // Whatever else is on a day full of events keeps its mark.
            const marks: Mark[] = [...Array<Mark>(Math.min(events, Math.max(1, 3 - +!!due - +!!todo - signs.length))).fill('event'), ...(todo ? ['task' as const] : []), ...(due ? ['bill' as const] : []), ...signs]
            marks.forEach((k) => used.add(k))
            // With room for it, a day says what is on it instead.
            const names: [Mark, string, string?][] = small ? [] : [...[...b.whole(s), ...timed.filter((e) => e.kind !== 'task')].map((e): [Mark, string, string] => ['event', e.name, hue(e.id)]), ...bills.map((x): [Mark, string] => ['bill', x.name]), ...[...tasks, ...loose].map((t): [Mark, string] => ['task', t.name])]
            const shown = names.slice(0, names.length > 3 ? 2 : 3)
            return (
              <button key={s} className={s.startsWith(m) ? 'd' : 'd out'} aria-label={says} aria-pressed={s === sel} aria-current={s === T ? 'date' : undefined}
                tabIndex={s === (days.includes(sel) ? sel : first) ? 0 : -1} onKeyDown={(e) => key(e, s)} onClick={() => { show(s); open({ is: 'day' }) }}>
                <span>{D(s).getUTCDate()}</span>
                <i aria-hidden="true">{(small ? marks : signs).map((k, i) => <Sign key={i} is={k} />)}</i>
                {names.length > 0 && <em aria-hidden="true">{shown.map(([k, n, h], i) => <s key={i} className={`chip ${k} ${h ?? ''}`}><Sign is={k} /><q>{brief(n)}</q></s>)}{names.length > shown.length && <small>{names.length - shown.length} more</small>}</em>}
              </button>
            )
          })}
        </div>
      </>}
      {view === 'month' && used.size > 0 && <p id="key" aria-hidden="true">{(Object.keys(KEY) as Mark[]).filter((k) => used.has(k)).map((k) => <span key={k}><Sign is={k} />{KEY[k]}</span>)}</p>}
    </section>
  )
}
