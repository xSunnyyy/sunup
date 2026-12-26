import { useEffect, useState, type ReactNode } from 'react'
import { useApp, useWidth, vars } from '../app'
import { quarter, type Timed } from '../logic/board'
import { clock, fmt, plus, short, span } from '../logic/dates'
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
  const R = hi - lo, px = W / R
  const at = (s: number, d: number, more = {}) => vars({ '--s': (s - lo) / R, '--d': d / R, ...more })

  const lay = lanes(ev), up = new Map<Timed, { row: number; right: boolean; at: number }>()
  const tall = (k: number) => (k > 1 ? Math.max(26, Math.floor((84 - 4 * (k - 1)) / k)) : 80)
  // An event too narrow for its name carries the name above it, on the lowest free row.
  const narrow = (e: Timed) => {
    const k = lay.get(e)![1], lines = k === 1 ? 3 : Math.floor(tall(k) / 18)
    return e.dur * px - (e.dur < 1.5 || k > 1 ? 21 : 27) < Math.max(...e.name.split(' ').map(wide), wide(e.name) / lines * (lines > 1 ? 1.25 : 1))
  }
  const taken: { a: number; z: number; x: number; row: number }[] = []
  if (!small && W) for (const e of [...ev].reverse()) if (narrow(e)) {
    const over = ev.filter((o) => lay.get(o)![0] < lay.get(e)![0] && o.time < e.time + e.dur && o.time + o.dur > e.time)
    const w = wide(e.name) + 14, rows = Array.from({ length: taken.length + 1 }, (_, i) => i)
    const spots = [0.5, 0.85, 0.15].map((at) => {
      const x = (e.time - lo + e.dur * at) * px, right = x + w > W, a = right ? x - w : x - 6, z = right ? x + 6 : x + w
      const clear = (row: number) => !taken.some((t) => t.row === row && a < t.z && z > t.a)
      // A stem may not run through another name, nor another stem through this one.
      const clean = (row: number) => clear(row) && !taken.some((t) => (t.row > row && t.x > a && t.x < z) || (t.row < row && x > t.a && x < t.z))
      // Past six rows, a crossed stem is better than a taller page.
      const row = rows.slice(0, 6).find(clean), hidden = over.some((o) => e.time + e.dur * at >= o.time && e.time + e.dur * at <= o.time + o.dur)
      // Best: nothing crossed. Then: rising from a part of the event that nothing above it covers.
      return { at, x, a, z, right, row: row ?? rows.find(clear)!, cost: (row == null ? 2 : 0) + (hidden ? 1 : 0) }
    })
    const best = spots.reduce((p, q) => (q.cost < p.cost ? q : p))
    taken.push(best)
    up.set(e, best)
  }
  // One row of names reads at a glance. Stacked ones do not, so then they go in a list under the line.
  const list = taken.some((t) => t.row > 0)
  const next = (x: number, y: number) => Math.abs(x - y) * px < 14

  const out: [number, ReactNode][] = [], was: string[] = []
  for (const e of ev) {
    const [l, k] = lay.get(e)!, end = e.time + e.dur, past = sel < T || (isT && end <= N), u = list ? undefined : up.get(e), bare = list && up.has(e)
    const before = ev.some((o) => o !== e && next(o.time + o.dur, e.time)), after = ev.some((o) => o !== e && next(e.time + e.dur, o.time))
    if (small && past && isT) { was.push(e.name); continue }
    const h = tall(k)
    const cls = ['ev', e.kind === 'task' && 'plan', past && 'past', e.done && 'dn', (e.dur < 1.5 || k > 1) && 's', u && 'up', bare && 'bare', after && 'by', u?.right && 'ra'].filter(Boolean).join(' ')
    out.push([e.time, (
      <li key={e.id + e.time} className={cls} aria-hidden={list || undefined} style={at(e.time, e.dur, { '--b': h + 'px', '--z': k - l, '--y': (k > 1 ? 64 + l * (h + 4) : 66) + 'px', '--h': Math.min(96, 46 + e.dur * 12) + 'px', ...(u && { '--k': 9 + 23 * u.row + (k > 1 ? l * (h + 4) - 2 : 0) + 'px', '--c': u.at * 100 + '%' }) })}>
        <button data-ed={e.id} tabIndex={list ? -1 : undefined} onClick={() => openId(e.id, e.on)} title={e.name} aria-label={`${e.name}, ${short(e.from)} to ${clock(e.until)}`}>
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
    const room = (to - from) * px, words = [t, 'Free', ''].find((x) => small || !x || room > x.length * 7.5 + 50)!
    if (!words && room <= 34) continue
    out.push([from + 0.001, <li key={'gap' + from} className="gap" style={at(from, to - from)}><button aria-label={t + ', plan something'} onClick={() => open({ is: 'plan', from, to })}>{words}</button></li>])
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
        {cal.cals.length > 0 && <button className="lk cals" onClick={() => open({ is: 'cals' })}>Calendars</button>}
      </div>
      <ol id="line" ref={line}>{out.sort((x, y) => x[0] - y[0]).map((x) => x[1])}</ol>
      {list && <ul id="names">{ev.map((e) => (
        <li key={e.id + e.time} className={[(sel < T || (isT && e.time + e.dur <= N)) && 'past', e.done && 'dn'].filter(Boolean).join(' ')}>
          <button data-ed={e.id} onClick={() => openId(e.id, e.on)}><span className="n">{e.name}</span><span className="t">{short(e.from)} to {clock(e.until)}</span></button>
        </li>
      ))}</ul>}
      <div id="also">
        {b.whole(sel).map((e) => <button key={e.id} data-ed={e.id} onClick={() => openId(e.id, e.on)}>{e.name}</button>)}
        {b.billsOn(sel).map((x) => <button key={x.id} className="beet" data-ed={x.id} onClick={() => openId(x.id, sel)}>{x.name} {x.auto ? 'on autopay' : 'due'}{x.amount != null && !b.hush && ', ' + b.usd(x.amount)}</button>)}
        {b.isPayday(sel) && <span>Payday</span>}
        {MKT[sel] && <span className="q">{MKT[sel]}</span>}
        {isT && MKT[plus(T, 1)] && <span className="q">Tomorrow: {MKT[plus(T, 1)]}</span>}
        {!isT && b.weather(sel) && <span className="q">{b.weather(sel)}</span>}
        {b.wet(sel) && <span>{b.wet(sel)}</span>}
        {gcal.to && (sel > gcal.to || sel < gcal.from!) && <span className="q">Google Calendar isn’t loaded for this day</span>}
        {isT && b.homelab && <span className="beet">{b.homelab}</span>}
      </div>
    </section>
  )
}
