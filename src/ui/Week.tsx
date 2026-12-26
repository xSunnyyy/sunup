import { Fragment, type ReactNode } from 'react'
import { scrollToDay, useApp, vars } from '../app'
import { clock, D, fmt, plus } from '../logic/dates'
import { MKT } from '../logic/market'

const md = (s: string) => fmt(s, { month: 'short', day: 'numeric' })
const market = (s: string) => s.replace(/, \d.*/, '').replace('US markets are closed', 'markets closed').replace('US markets close early', 'markets close early')
const p = (h: number) => Math.max(0, Math.min(1, (h - 7) / 15))

export function Week() {
  const { b, small, sel, wk, setWk, show } = useApp(), { T, N } = b
  return (
    <section id="week" aria-label="The week">
      <div className="head">
        <h2>{wk === T ? 'Next seven days' : `${md(wk)} to ${md(plus(wk, 6))}`}</h2>
        <span style={{ display: 'flex' }}>
          <button className="ar" aria-label="Previous seven days" onClick={() => setWk(plus(wk, -7))} />
          <button className="ar n" aria-label="Next seven days" onClick={() => setWk(plus(wk, 7))} />
        </span>
      </div>
      {[0, 1, 2, 3, 4, 5, 6].map((i) => {
        const s = plus(wk, i), ev = b.timed(s), todo = b.loose(s), whole = b.whole(s), rough = b.rough(s)
        const text: ReactNode[] = [
          ...whole.map((e) => e.name), ...(ev.length > 2 ? [`${ev.length} ${ev.some((e) => e.kind === 'task') ? 'things' : 'events'}${small || whole.length ? '' : ` from ${clock(ev[0]!.time)}`}`] : ev.map((e) => e.name)),
          ...b.billsOn(s).map((x) => <span className="beet">{x.name} due</span>),
          b.isPayday(s) && 'Payday', todo > 0 && todo + ' to do', MKT[s] && market(MKT[s]), rough,
        ].filter(Boolean)
        return (
          <button key={i} className="wk" title={ev.length > 2 ? ev.map((e) => e.name).join(', ') : undefined} aria-pressed={s === sel} onClick={() => { show(s); scrollToDay() }}>
            <b>{s === T ? 'Today' : `${fmt(s, { weekday: 'short' })} ${D(s).getUTCDate()}`}</b>
            <span className="tk" aria-hidden="true">
              {ev.map((e) => <i key={e.id + e.time} className={e.kind === 'task' ? 'p' : ''} style={vars({ '--s': p(e.time), '--d': p(e.time + e.dur) - p(e.time) })} />)}
              {s === T && <i className="nx" style={vars({ '--s': p(N) })} />}
            </span>
            <span className="x">{text.length ? text.map((t, j) => <Fragment key={j}>{j > 0 && ', '}{t}</Fragment>) : 'Open'}</span>
          </button>
        )
      })}
    </section>
  )
}
