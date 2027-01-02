import type { KeyboardEvent, MouseEvent } from 'react'
import { useApp, useHue } from '../app'
import { clock, D, fmt, short } from '../logic/dates'
import { lanes } from '../logic/lanes'
import { brief } from '../logic/links'
import { useStore } from '../store'
import { Icon } from './Day'
import { Sign, useDays } from './Month'

/** The hours of a few days, with everything at its time. `days` are the columns, `strip` the days across the top. */
export function Week({ days, strip, pick, onKey }: { days: string[]; strip: string[]; pick: (s: string) => void; onKey: (e: KeyboardEvent, s: string) => void }) {
  const { b, sel, show, open, openId } = useApp(), { cal } = useStore(), hue = useHue(), look = useDays(), { T, N } = b, one = days.length === 1
  const calls = new Set(cal.ev.filter((e) => e.join).map((e) => e.id)), all = days.map((s) => ({ s, ev: b.timed(s) })), now = days.includes(T)
  const lo = Math.floor(Math.min(7, now ? N : 7, ...all.flatMap((d) => d.ev.map((e) => e.time)))), hi = Math.min(24, Math.ceil(Math.max(20, now ? N + 0.5 : 0, ...all.flatMap((d) => d.ev.map((e) => e.time + e.dur)))))
  const y = (h: number) => `${((h - lo) / (hi - lo)) * 100}%`, hours = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i)
  const add = (s: string) => (e: MouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    show(s)
    // From the keyboard there is no place that was pressed.
    open({ is: 'edit', id: null, kind: 'event', at: e.detail ? Math.floor((lo + ((e.clientY - r.top) / r.height) * (hi - lo)) * 2) / 2 : s === T ? Math.min(23, Math.ceil(N)) : 9 })
  }
  return (
    <div id="week" className={one ? 'one' : undefined} style={{ '--n': days.length, '--of': strip.length } as object}>
      <div className="strip">{strip.map((s) => {
        const { says, signs } = look(s)
        return <button key={s} aria-label={says} aria-pressed={s === sel} aria-current={s === T ? 'date' : undefined} tabIndex={s === sel ? 0 : -1} onKeyDown={(e) => onKey(e, s)} onClick={() => pick(s)}>
          {fmt(s, { weekday: 'short' })}<b>{D(s).getUTCDate()}</b><i aria-hidden="true">{signs.map((k) => <Sign key={k} is={k} />)}</i></button>
      })}</div>
      <div className="whole">{days.map((s) => {
        const { loose, bills } = look(s), rows = [...b.whole(s).map((e) => ({ k: 'event' as const, id: e.id, name: e.name, on: e.on })), ...bills.map((x) => ({ k: 'bill' as const, id: x.id, name: x.name, on: s })), ...loose.map((t) => ({ k: 'task' as const, id: t.id, name: t.name, on: s }))], most = one ? 8 : 3, some = rows.slice(0, rows.length > most ? most - 1 : most)
        return <div key={s}>{some.map((x) => <button key={x.k + x.id} className={`chip ${x.k} ${x.k === 'event' ? hue(x.id) : ''}`} data-ed={x.id} title={brief(x.name)} onClick={() => openId(x.id, x.on)}><Sign is={x.k} /><q>{brief(x.name)}</q></button>)}
          {rows.length > some.length && <button className="chip more" aria-label={`${rows.length - some.length} more on ${fmt(s, { weekday: 'long' })}`} onClick={() => pick(s)}>{rows.length - some.length} more</button>}</div>
      })}</div>
      <div className="hours" style={{ minHeight: (hi - lo) * 54 }}>
        {hours.map((h) => <span key={h} className="hr" style={{ top: y(h) }} aria-hidden="true">{h < hi && !(now && N - h > -0.3 && N - h < 0.65) && clock(h % 24)}</span>)}
        {all.map(({ s, ev }, c) => <div key={s} className={s === T ? 'col today' : 'col'} style={{ gridColumn: c + 2 }}>
          <button className="free" aria-label={`Add to ${fmt(s, { weekday: 'long', month: 'long', day: 'numeric' })}`} title="Add something here" onClick={add(s)} />
          {lanes(ev).map(({ e, at, of }) => {
            const over = s < T || (s === T && e.time + e.dur <= N), is = e.kind === 'task' ? 'task' : calls.has(e.id) ? 'call' : 'event'
            return <button key={e.id + e.time} className={['block', e.kind, e.kind === 'event' && hue(e.id), e.dur < 0.9 && 'low', of > 1 && 'half', over && 'over-by', e.done && 'dn'].filter(Boolean).join(' ')} data-ed={e.id}
              style={{ top: y(e.time), height: `max(25px, calc(${(e.dur / (hi - lo)) * 100}% - 3px))`, left: `${(at / of) * 100}%`, width: `calc(${100 / of}% - 4px)` }} onClick={() => openId(e.id, e.on)}>
              <span className="tile"><Icon is={is} size={18} /></span><span><b>{brief(e.name)}</b> <small>{short(e.from)} to {clock(e.until)}</small></span></button>
          })}
          {s === T && <i className="nowline" style={{ top: y(N) }} aria-hidden="true" />}
        </div>)}
        {now && <span className="nowat" style={{ top: y(N) }} aria-hidden="true">{clock(N)}</span>}
      </div>
    </div>
  )
}
