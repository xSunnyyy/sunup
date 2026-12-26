import { useEffect, useState, type ReactNode } from 'react'
import { useApp, useWidth, vars } from '../app'
import { quarter, type Timed } from '../logic/board'
import { clock, fmt, plus, short, span } from '../logic/dates'
import { MKT } from '../logic/market'
import { stretch } from '../logic/stretch'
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

const pen = document.createElement('canvas').getContext('2d')!, FONT = '620 16px Archivo'
/** How wide a name is, in the type that events use. */
const wide = (s: string) => { pen.font = FONT + ', sans-serif'; return pen.measureText(s).width }

export function Day() {
  const [, loaded] = useState(false)
  useEffect(() => { void document.fonts.load(FONT).then(() => loaded(true), () => {}) }, [])
  const { b, small, sel, show, open, openId } = useApp(), { gcal, cal } = useStore(), [line, W] = useWidth<HTMLOListElement>()
  const { T, N } = b, isT = sel === T, ev = b.timed(sel)
  const lo = Math.floor(Math.min(7, isT ? N : 7, ...ev.map((e) => e.time)))
  const hi = Math.min(24, Math.ceil(Math.max(21, isT ? N + 0.5 : 0, ...ev.map((e) => e.time + e.dur))))
  const lay = lanes(ev), tall = (k: number) => (k > 1 ? Math.max(26, Math.floor((84 - 4 * (k - 1)) / k)) : 80)
  const { x, tight } = stretch(small ? [] : ev.map((e) => {
    const k = lay.get(e)![1], lines = k === 1 ? 3 : Math.floor((tall(k) - 2) / 18), pad = e.dur < 1.5 || k > 1 ? 24 : 30
    // Words rarely break evenly, so more than one line needs some slack. A word as long as an address may break.
    return { ...e, need: pad + Math.max(Math.min(240, Math.max(...e.name.split(' ').map(wide))), Math.min(320, wide(e.name) / lines * (lines > 1 ? 1.25 : 1))) }
  }), lo, hi, W || 1)
  const at = (s: number, d: number, more = {}) => vars({ '--s': x(s) / (W || 1), '--d': (x(s + d) - x(s)) / (W || 1), ...more })
  const next = (from: number, to: number) => Math.abs(x(from) - x(to)) < 14

  const out: [number, ReactNode][] = [], was: string[] = []
  for (const e of ev) {
    const [l, k] = lay.get(e)!, end = e.time + e.dur, past = sel < T || (isT && end <= N)
    const before = ev.some((o) => o !== e && next(o.time + o.dur, e.time)), after = ev.some((o) => o !== e && next(e.time + e.dur, o.time))
    if (small && past && isT) { was.push(e.name); continue }
    const h = tall(k)
    const cls = ['ev', e.kind === 'task' && 'plan', past && 'past', e.done && 'dn', (e.dur < 1.5 || k > 1) && 's', after && 'by', tight && 'tight'].filter(Boolean).join(' ')
    out.push([e.time, (
      <li key={e.id + e.time} className={cls} style={at(e.time, e.dur, { '--b': h + 'px', '--z': k - l, '--y': (k > 1 ? 64 + l * (h + 4) : 66) + 'px', '--h': Math.min(96, 46 + e.dur * 12) + 'px', '--n': k > 1 ? Math.max(1, Math.floor(h / 18)) : 4 })}>
        <button data-ed={e.id} onClick={() => openId(e.id, e.on)} title={e.name} aria-label={`${e.name}, ${short(e.from)} to ${clock(e.until)}`}>
          {k === 1 && e.kind !== 'task' && <>{!before && <span className="fl l" />}{!after && <span className="fl r" />}</>}
          <span className="n">{e.name}</span>{' '}
          <span className="t">{short(e.from)} to {clock(e.until)}</span>
        </button>
      </li>
    )])
  }
  if (was.length) out.unshift([lo - 1, <li key="was" className="was">Earlier: {was.join(', ')}</li>])
  if (sel >= T) for (const [from, to] of b.gaps(sel, isT ? quarter(N) : lo, hi)) {
    const t = !ev.length ? 'The day is open. Plan something' : isT && from - N < 0.3 && to < hi ? 'Free until ' + clock(to) : to >= hi ? 'Free after ' + clock(from) : span(to - from) + ' free'
    // The words need the room they take, plus the + before them and air before the next event.
    const room = x(to) - x(from), words = [t, 'Free', ''].find((x) => small || !x || room > x.length * 7.5 + 50)!
    if (!words && room <= 34) continue
    out.push([from + 0.001, <li key={'gap' + from} className="gap" style={at(from, to - from)}><button aria-label={t + ', plan something'} onClick={() => open({ is: 'plan', from, to })}>{words}</button></li>])
  }
  if (isT) out.push([N, <li key="now" className="nw" style={at(N, 0)}><b className={x(N) < 34 ? 'e0' : ''}>{clock(N)}</b></li>])
  if (sel < T && !ev.length) out.push([lo, <li key="none" className="gap" style={at(lo, 1)}><button disabled>Nothing was planned</button></li>])
  // Hours, and any start that is not on one. Where two would touch, a start goes before an hour, and the time now before both.
  const half = (h: number) => (h % 1 ? 21 : 9), marks: number[] = []
  const hours = Array.from({ length: hi - lo - 1 }, (_, i) => lo + 1 + i), starts = small ? [] : ev.map((e) => e.time).filter((h) => h % 1 && h > lo)
  for (const h of [...starts, ...hours]) {
    if (W - x(h) < half(h) || (isT && Math.abs(x(h) - x(N)) < 48 + half(h)) || marks.some((m) => Math.abs(x(m) - x(h)) < half(m) + half(h) + 8)) continue
    marks.push(h)
    out.push([99, <li key={'h' + h} className="hr" aria-hidden="true" style={at(h, 0)}><span>{short(h)}</span></li>])
  }

  return (
    <section id="day" aria-label="Your day">
      <div className="nav">
        <h2>{isT ? 'Today' : fmt(sel, { weekday: 'long', month: 'long', day: 'numeric' })}</h2>
        <button className="ar" aria-label="Previous day" onClick={() => show(plus(sel, -1))} />
        <button className="ar n" aria-label="Next day" onClick={() => show(plus(sel, 1))} />
        {((!isT && b.weather(sel)) || b.wet(sel)) && <p id="sky">
          {!isT && b.weather(sel) && <span className="q">{b.weather(sel)}</span>}
          {b.wet(sel) && <span>{b.wet(sel)}</span>}
        </p>}
        {!isT && <button className="lk" onClick={() => show(T)}>Back to today</button>}
        {cal.cals.length > 0 && <button className="lk cals" onClick={() => open({ is: 'cals' })}>Calendars</button>}
      </div>
      <ol id="line" ref={line}>{out.sort((x, y) => x[0] - y[0]).map((x) => x[1])}</ol>
      <div id="also">
        {b.whole(sel).map((e) => <button key={e.id} data-ed={e.id} onClick={() => openId(e.id, e.on)}>{e.name}</button>)}
        {b.billsOn(sel).map((x) => <button key={x.id} className="beet" data-ed={x.id} onClick={() => openId(x.id, sel)}>{x.name} {x.auto ? 'on autopay' : 'due'}{x.amount != null && !b.hush && ', ' + b.usd(x.amount)}</button>)}
        {b.isPayday(sel) && <span>Payday</span>}
        {MKT[sel] && <span className="q">{MKT[sel]}</span>}
        {isT && MKT[plus(T, 1)] && <span className="q">Tomorrow: {MKT[plus(T, 1)]}</span>}
        {gcal.to && (sel > gcal.to || sel < gcal.from!) && <span className="q">Google Calendar isn’t loaded for this day</span>}
        {isT && b.homelab && <span className="beet">{b.homelab}</span>}
      </div>
    </section>
  )
}
