import type { ReactNode } from 'react'
import { useApp, useWidth, vars } from '../app'
import { quarter, type Timed } from '../logic/board'
import { clock, fmt, plus, short, span, usd } from '../logic/dates'
import { MKT } from '../logic/market'
import { useStore } from '../store'

/** Overlapping events share the height of the line: each gets a lane out of its group's total. */
function lanes(ev: Timed[]) {
  const lay = new Map<Timed, [lane: number, of: number]>()
  let group: Timed[] = [], end = -1
  const shut = () => {
    const k = Math.max(0, ...group.map((e) => lay.get(e)![0])) + 1
    group.forEach((e) => lay.set(e, [lay.get(e)![0], k]))
    group = []
  }
  for (const e of ev) {
    if (group.length && e.time >= end - 0.001) shut()
    const used = new Set(group.filter((g) => g.time + g.dur > e.time + 0.001).map((g) => lay.get(g)![0]))
    let l = 0
    while (used.has(l)) l++
    end = Math.max(group.length ? end : -1, e.time + e.dur)
    lay.set(e, [l, 1])
    group.push(e)
  }
  if (group.length) shut()
  return lay
}

export function Day() {
  const { b, small, sel, show, open, openId } = useApp(), { gcal } = useStore(), [line, W] = useWidth<HTMLOListElement>()
  const { T, N } = b, isT = sel === T, ev = b.timed(sel)
  const lo = Math.floor(Math.min(7, isT ? N : 7, ...ev.map((e) => e.time)))
  const hi = Math.min(24, Math.ceil(Math.max(21, isT ? N + 0.5 : 0, ...ev.map((e) => e.time + e.dur))))
  const R = hi - lo, px = W / R
  const at = (s: number, d: number, more = {}) => vars({ '--s': (s - lo) / R, '--d': d / R, ...more })

  // An event too narrow for its name carries the name above it, on the lowest free row.
  const lay = lanes(ev), up = new Map<Timed, { row: number; right: boolean }>(), taken: [number, number, number][] = []
  if (!small) for (const e of [...ev].reverse()) {
    if (lay.get(e)![1] > 1 || e.dur * px >= e.name.length * 3.4 + 34 || e.dur * px >= 104) continue
    const x = (e.time - lo + e.dur / 2) * px, w = e.name.length * 8.4 + 14, right = x + w > W, a = right ? x - w : x
    let row = 0
    while (row < 2 && taken.some((t) => t[2] === row && a < t[1] && a + w > t[0])) row++
    taken.push([a, a + w, row])
    up.set(e, { row, right })
  }

  const out: [number, ReactNode][] = [], was: string[] = []
  for (const e of ev) {
    const [l, k] = lay.get(e)!, end = e.time + e.dur, past = sel < T || (isT && end <= N), u = up.get(e)
    if (small && past && isT) { was.push(e.name); continue }
    const h = k > 1 ? Math.max(26, Math.floor((84 - 4 * (k - 1)) / k)) : 80
    const cls = ['ev', e.kind === 'task' && 'plan', past && 'past', e.done && 'dn', (e.dur < 1.5 || k > 1) && 's', u && 'up', u?.right && 'ra'].filter(Boolean).join(' ')
    out.push([e.time, (
      <li key={e.id + e.time} className={cls} style={at(e.time, e.dur, { '--b': h + 'px', '--y': (k > 1 ? 64 + l * (h + 4) : 66) + 'px', '--h': Math.min(96, 46 + e.dur * 12) + 'px', ...(u && { '--k': [9, 32, 55][u.row] + 'px' }) })}>
        <button data-ed={e.id} onClick={() => openId(e.id)} title={e.name} aria-label={`${e.name}, ${clock(e.from)} to ${clock(e.until)}`} style={{ fontStretch: Math.max(82, Math.min(118, 76 + e.dur * 18)) + '%' }}>
          {k === 1 && e.kind !== 'task' && <><span className="fl l" /><span className="fl r" /></>}
          <span className="n">{!small && k > 1 && e.dur * px < 64 ? '' : e.name}</span>
          <span className="t">{short(e.from)} to {clock(e.until)}</span>
        </button>
      </li>
    )])
  }
  if (was.length) out.unshift([lo - 1, <li key="was" className="was">Earlier: {was.join(', ')}</li>])
  if (sel >= T) for (const [from, to] of b.gaps(sel, isT ? quarter(N) : lo, hi)) {
    const wide = (to - from) * px > 150 || small
    if (!wide && (to - from) * px <= 34) continue
    const t = !ev.length ? 'The day is open. Plan something' : isT && from - N < 0.3 && to < hi ? 'Free until ' + clock(to) : to >= hi ? 'Free after ' + clock(from) : span(to - from) + ' free'
    out.push([from + 0.001, <li key={'gap' + from} className="gap" style={at(from, to - from)}><button aria-label={t + ', plan something'} onClick={() => open({ is: 'plan', from, to })}>{wide ? t : ''}</button></li>])
  }
  if (isT) out.push([N, <li key="now" className="nw" style={at(N, 0)}><b className={(N - lo) * px < 34 ? 'e0' : ''}>{clock(N)}</b></li>])
  if (sel < T && !ev.length) out.push([lo, <li key="none" className="gap" style={at(lo, 1)}><button disabled>Nothing was planned</button></li>])
  const step = px < 46 ? 2 : 1
  for (let i = lo + step; i < hi; i += step) if (!(isT && Math.abs(i - N) * px < 46)) out.push([99, <li key={'h' + i} className="hr" aria-hidden="true" style={at(i, 0)}><span>{i % 12 || 12}</span></li>])

  return (
    <section id="day" aria-label="Your day">
      <div className="nav">
        <h2>{isT ? 'Today' : fmt(sel, { weekday: 'long', month: 'long', day: 'numeric' })}</h2>
        <button className="ar" aria-label="Previous day" onClick={() => show(plus(sel, -1))} />
        <button className="ar n" aria-label="Next day" onClick={() => show(plus(sel, 1))} />
        {!isT && <button className="lk" onClick={() => show(T)}>Back to today</button>}
        {gcal.cals.length > 0 && <button className="lk cals" onClick={() => open({ is: 'cals' })}>Calendars</button>}
      </div>
      <ol id="line" ref={line}>{out.sort((x, y) => x[0] - y[0]).map((x) => x[1])}</ol>
      <div id="also">
        {b.whole(sel).map((e) => <button key={e.id} data-ed={e.id} onClick={() => openId(e.id)}>{e.name}</button>)}
        {b.billsOn(sel).map((x) => <button key={x.id} className="beet" data-ed={x.id} onClick={() => openId(x.id)}>{x.name} {x.auto ? 'on autopay' : 'due'}{x.amount != null && ', ' + usd(x.amount)}</button>)}
        {b.isPayday(sel) && <span>Payday</span>}
        {MKT[sel] && <span className="q">{MKT[sel]}</span>}
        {isT && MKT[plus(T, 1)] && <span className="q">Tomorrow: {MKT[plus(T, 1)]}</span>}
        {!isT && b.weather(sel) && <span className="q">{b.weather(sel)}</span>}
        {isT && b.down.length > 0 && <span className="beet">Homelab down: {b.down.join(', ')}</span>}
      </div>
    </section>
  )
}
