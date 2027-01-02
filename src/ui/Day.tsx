import type { ReactNode } from 'react'
import { useApp, useHue } from '../app'
import { quarter } from '../logic/board'
import { clock, fmt, plus, short, span } from '../logic/dates'
import { MKT } from '../logic/market'
import { useStore } from '../store'
import { brief } from '../logic/links'
import { Linked, Press } from './Named'

const ICON = {
  event: 'M4 9.5h16M8 3v4M16 3v4M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z',
  call: 'M5 6.5h8a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM15 11l6-3.5v9L15 13',
  task: 'M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8 12.3l2.8 2.7L16 9.5',
  bill: 'M12 3v18M16.5 7.5C15.8 6 14.200 5.500 12 5.500c-2.600 0-4.500 1.200-4.500 3.200 0 4.600 9.300 2 9.300 6.600 0 2-2 3.200-4.800 3.200-2.500 0-4.200-.8-5-2.500',
  market: 'M4 19.500h16M7 16v-5M12 16V5M17 16V9',
  payday: 'M3 6h18v12H3zM12 11.9v.2',
  clear: 'M12 7.500a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.400 1.400M17.600 17.600L19 19M19 5l-1.400 1.400M6.400 17.600L5 19',
  weather: 'M7 14a4 4 0 0 1 .5-8 5.5 5.5 0 0 1 10.3 1.6A3.3 3.3 0 0 1 17.5 14zM8 18v2.5M12.500 18v2.5M17 18v2.5',
}
export const Icon = ({ is, size = 22, bold = 1.8 }: { is: keyof typeof ICON; size?: number; bold?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={bold} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICON[is]} /></svg>
)
const Tile = ({ is, hue = '' }: { is: keyof typeof ICON; hue?: string }) => (
  <span className={`tile ${is} ${hue}`} aria-hidden="true"><Icon is={is} /></span>
)

/** The day that is picked, in order: what lasts all day, then each thing at its time with the free time between. */
export function Day() {
  const { b, small, sel, show, open, openId } = useApp(), { gcal, cal } = useStore(), hue = useHue()
  const { T, N } = b, isT = sel === T, ev = b.timed(sel)
  const lo = Math.floor(Math.min(7, isT ? N : 7, ...ev.map((e) => e.time)))
  const hi = Math.min(24, Math.ceil(Math.max(21, isT ? N + 0.5 : 0, ...ev.map((e) => e.time + e.dur))))
  const calls = new Set(cal.ev.filter((e) => e.join).map((e) => e.id))

  const out: [number, ReactNode][] = [], was: string[] = []
  for (const e of ev) {
    const end = e.time + e.dur, past = sel < T || (isT && end <= N), on = isT && !past && e.time <= N
    if (small && past && isT) { was.push(brief(e.name)); continue }
    out.push([e.time, (
      <li key={e.id + e.time} className={['ev', past && 'past', e.done && 'dn'].filter(Boolean).join(' ')}>
        <Press className="row" id={e.id} name={e.name} onClick={() => openId(e.id, e.on)} label={`${brief(e.name)}, ${short(e.from)} to ${clock(e.until)}`}>
          <Tile is={e.kind === 'task' ? 'task' : calls.has(e.id) ? 'call' : 'event'} hue={e.kind === 'task' ? '' : hue(e.id)} />
          <span className="what"><span className="n"><Linked name={e.name} /></span>{' '}<span className="t">{short(e.from)} to {clock(e.until)}</span>{on && <span className="t">, happening now</span>}</span>
        </Press>
      </li>
    )])
  }
  if (was.length) out.unshift([lo - 1, <li key="was" className="was">Earlier: {was.join(', ')}</li>])
  if (sel >= T) for (const [from, to] of b.gaps(sel, isT ? quarter(N) : lo, hi)) {
    const t = !ev.length ? 'The day is open. Plan something' : isT && from - N < 0.3 && to < hi ? 'Free until ' + clock(to) : to >= hi ? 'Free after ' + clock(from) : span(to - from) + ' free'
    out.push([from + 0.001, <li key={'gap' + from} className="gap"><button aria-label={t + ', plan something'} onClick={() => open({ is: 'plan', from, to })}>{t}</button></li>])
  }
  if (isT) out.push([N, <li key="now" className="nw"><b>{clock(N)}</b></li>])
  if (sel < T && !ev.length) out.push([lo, <li key="none" className="none">Nothing was planned.</li>])

  return (
    <section id="day" aria-label="Daily schedule">
      <div className="nav">
        <h2>{isT ? 'Today' : fmt(sel, { weekday: 'long', month: 'long', day: 'numeric' })}</h2>
        <button className="ar" aria-label="Previous day" onClick={() => show(plus(sel, -1))} />
        <button className="ar n" aria-label="Next day" onClick={() => show(plus(sel, 1))} />
        {((!isT && b.weather(sel)) || b.wet(sel)) && <p id="sky">
          {!isT && b.weather(sel) && <span className="q">{b.weather(sel)}</span>}
          {b.wet(sel) && <span>{b.wet(sel)}</span>}
        </p>}
        {!isT && <button className="lk" onClick={() => show(T)}>Back to today</button>}
      </div>
      <ul id="also">
        {b.whole(sel).map((e) => <li key={e.id}><Press className="row" id={e.id} name={e.name} onClick={() => openId(e.id, e.on)}><Tile is="event" hue={hue(e.id)} /><span className="what"><span className="n"><Linked name={e.name} /></span>{' '}<span className="t">All day</span></span></Press></li>)}
        {b.billsOn(sel).map((x) => <li key={x.id}><button className="row" data-ed={x.id} onClick={() => openId(x.id, sel)}><Tile is="bill" /><span className="what"><span className="n">{x.name}</span>{' '}<span className="t">{x.auto ? 'On autopay' : 'Bill due'}{x.amount != null && !b.hush && ', ' + b.usd(x.amount)}</span></span></button></li>)}
        {b.isPayday(sel) && <li className="row"><Tile is="payday" /><span className="what"><span className="n">Payday</span></span></li>}
        {MKT[sel] && <li className="row"><Tile is="market" /><span className="what"><span className="n">{MKT[sel]}</span></span></li>}
      </ul>
      <ol id="line">{out.sort((x, y) => x[0] - y[0]).map((x) => x[1])}</ol>
      <div className="foot">
        {isT && MKT[plus(T, 1)] && <span className="q">Tomorrow: {MKT[plus(T, 1)]}</span>}
        {gcal.to && (sel > gcal.to || sel < gcal.from!) && <span className="q">Google Calendar isn’t loaded for this day</span>}
        {isT && b.homelab && <span className="bad">{b.homelab}</span>}
      </div>
    </section>
  )
}
