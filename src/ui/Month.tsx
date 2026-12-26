import { useRef, useState, type KeyboardEvent } from 'react'
import { scrollToDay, useApp } from '../app'
import { D, daysIn, fmt, pad, plus } from '../logic/dates'
import { useStore } from '../store'

const STEP: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }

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
          const events = timed.filter((e) => e.kind !== 'task').length + b.whole(s).length, things = events + todo
          // A bill or a to-do keeps its dot on a day full of events.
          const dots = [...Array<string>(Math.max(0, Math.min(events, 3 - +!!due - +!!todo))).fill('event'), ...(todo ? ['task'] : []), ...(due ? ['bill'] : [])]
          const says = [fmt(s, { weekday: 'long', month: 'long', day: 'numeric' }), s === T && 'today', things && `${things} thing${things > 1 ? 's' : ''}`, due && `${due} bill${due > 1 ? 's' : ''} due`].filter(Boolean).join(', ')
          return (
            <button key={s} className={s.startsWith(m) ? 'd' : 'd out'} aria-label={says} aria-pressed={s === sel} aria-current={s === T ? 'date' : undefined}
              tabIndex={s === (days.includes(sel) ? sel : first) ? 0 : -1} onKeyDown={(e) => key(e, s)} onClick={() => { show(s); scrollToDay() }}>
              <span>{D(s).getUTCDate()}</span>
              <i aria-hidden="true">{dots.map((k, i) => <u key={i} className={k} />)}</i>
            </button>
          )
        })}
      </div>
    </section>
  )
}
