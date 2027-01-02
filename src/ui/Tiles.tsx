import type { ReactNode } from 'react'
import { useApp } from '../app'
import { clock, fmt, span } from '../logic/dates'
import { brief } from '../logic/links'
import { leftOver, spend } from '../logic/spend'
import { useStore } from '../store'
import { Icon } from './Day'

type Look = 'yours' | 'event' | 'task' | 'bill'
const Tile = ({ look, is, label, sub, children, href, onClick }: { look: Look; is: 'payday' | 'event' | 'task' | 'bill'; label: string; sub: ReactNode; children: ReactNode; href?: string; onClick?: () => void }) => {
  const inside = <><span className="tl"><Icon is={is} />{label}</span><b>{children}</b><small>{sub}</small></>, of = 'stat ' + look
  return <li>{href ? <a className={of} href={href}>{inside}</a> : onClick ? <button className={of} onClick={onClick}>{inside}</button> : <div className={of}>{inside}</div>}</li>
}

/** Today in four numbers. Each kind of thing has its own color, the same one it has in the calendar. */
export function Tiles() {
  const { b, openId } = useApp(), { cards } = useStore(), { T, N, money: m, usd } = b
  const left = leftOver(m, spend(Object.values(cards), T, m.last, m.counted, m.month)).left
  const day = m.end && fmt(m.end, { weekday: 'short', month: 'short', day: 'numeric' })
  const next = b.timed(T).find((e) => e.time > N && !e.done), todo = b.tasks.now.filter((t) => !t.done), old = todo.filter((t) => t.date < T).length, late = m.un.filter((r) => r.late).length
  return (
    <ul id="tiles" className="tiles" aria-label="Today at a glance">
      {left != null && <Tile look="yours" is="payday" href="#budget" label={left < 0 ? 'Short' : 'Left to spend'} sub={day ? `until payday, ${day}` : 'for the next two weeks'}>{usd(Math.abs(left))}</Tile>}
      <Tile look="event" is="event" label="Next up" onClick={next && (() => openId(next.id, next.on))} sub={next ? `${brief(next.name)}, in ${span(next.time - N)}` : 'Nothing more on the calendar today'}>{next ? clock(next.time) : 'Clear'}</Tile>
      <Tile look="task" is="task" label="To do" sub={old ? `${old} left over from before` : todo.length ? 'for today' : 'Nothing waiting'}>{todo.length}</Tile>
      <Tile look="bill" is="bill" href="#budget" label="Bills due" sub={m.un.length ? `${usd(m.sum)}${late ? `, ${late} overdue` : m.end ? ', before payday' : ', in two weeks'}` : m.end ? 'before payday' : 'in the next two weeks'}>{m.un.length}</Tile>
    </ul>
  )
}
