import { useRef, useState, type KeyboardEvent } from 'react'
import { scrollToDay, useApp } from '../app'
import { D, daysIn, fmt, pad, plus } from '../logic/dates'
import { MKT } from '../logic/market'
import { useStore } from '../store'
import { Icon } from './Day'

const STEP: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
const KEY = { event: 'Event', task: 'To do', bill: 'Bill due', payday: 'Payday', market: 'Market day', weather: 'Bad weather' } as const
type Mark = keyof typeof KEY
const Sign = ({ is }: { is: Mark }) => is === 'payday' || is === 'market' || is === 'weather' ? <Icon is={is} size={13} bold={2.6} /> : <u className={is} />

export function Month() {
  const { b, sel, show, open } = useApp(), { cal } = useStore(), { T } = b, grid = useRef<HTMLDivElement>(null)
  // Leafing to another month lasts until a day is picked.
  const [leaf, setLeaf] = useState<{ sel: string; m: string } | null>(null)
  const m = leaf?.sel === sel ? leaf.m : sel.slice(0, 7), first = m + '-01', at = D(first)
  const n = daysIn(at.getUTCFullYear(), at.getUTCMonth()), lead = at.getUTCDay()
  const days = Array.from({ length: Math.ceil((lead + n) / 7) * 7 }, (_, i) => plus(first, i - lead))
  const turn = (by: number) => { const d = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + by, 1)); setLeaf({ sel, m: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}` }) }
  const key = (e: KeyboardEvent, s: string) => {
    const by = STEP[e.key]
    if (!by) return
    e.preventDefault()
    show(plus(s, by))
    requestAnimationFrame(() => grid.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus())
  }
  const used = new Set<Mark>()
  return (
    <section id="month" aria-label="Calendar">
      <div className="nav">
        <h2>{fmt(first, { month: 'long', year: 'numeric' })}</h2>
        <button className="ar" aria-label="Previous month" onClick={() => turn(-1)} />
        <button className="ar n" aria-label="Next month" onClick={() => turn(1)} />
        {cal.cals.length > 0 && <button className="lk cals" onClick={() => open({ is: 'cals' })}>Calendars</button>}
      </div>
      <div className="dow" aria-hidden="true">{days.slice(0, 7).map((s) => <span key={s}>{fmt(s, { weekday: 'short' })}</span>)}</div>
      <div className="grid" ref={grid}>
        {days.map((s) => {
          const timed = b.timed(s).filter((e) => !e.cont), todo = b.loose(s) + timed.filter((e) => e.kind === 'task').length, due = b.billsOn(s).length
          const events = timed.filter((e) => e.kind !== 'task').length + b.whole(s).length
          const rough = b.rough(s), signs: Mark[] = [...(b.isPayday(s) ? ['payday' as const] : []), ...(MKT[s] ? ['market' as const] : []), ...(rough ? ['weather' as const] : [])]
          // Whatever else is on a day full of events keeps its mark.
          const marks: Mark[] = [...Array<Mark>(Math.min(events, Math.max(1, 3 - +!!due - +!!todo - signs.length))).fill('event'), ...(todo ? ['task' as const] : []), ...(due ? ['bill' as const] : []), ...signs]
          marks.forEach((k) => used.add(k))
          const says = [fmt(s, { weekday: 'long', month: 'long', day: 'numeric' }), s === T && 'today', events && `${events} event${events > 1 ? 's' : ''}`, todo && `${todo} to-do${todo > 1 ? 's' : ''}`, due && `${due} bill${due > 1 ? 's' : ''} due`, b.isPayday(s) && 'Payday', MKT[s], rough].filter(Boolean).join(', ')
          return (
            <button key={s} className={s.startsWith(m) ? 'd' : 'd out'} aria-label={says} aria-pressed={s === sel} aria-current={s === T ? 'date' : undefined}
              tabIndex={s === (days.includes(sel) ? sel : first) ? 0 : -1} onKeyDown={(e) => key(e, s)} onClick={() => { show(s); scrollToDay() }}>
              <span>{D(s).getUTCDate()}</span>
              <i aria-hidden="true">{marks.map((k, i) => <Sign key={i} is={k} />)}</i>
            </button>
          )
        })}
      </div>
      {used.size > 0 && <p id="key" aria-hidden="true">{(Object.keys(KEY) as Mark[]).filter((k) => used.has(k)).map((k) => <span key={k}><Sign is={k} />{KEY[k]}</span>)}</p>}
    </section>
  )
}
