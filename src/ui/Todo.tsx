import { useApp } from '../app'
import { repeats } from '../logic/board'
import { cap, clock, plus, short } from '../logic/dates'
import type { Row } from '../logic/types'
import { brief } from '../logic/links'
import { Fold } from './Fold'
import { Linked, Press } from './Named'

export function Todo() {
  const { b, open, openId, toggle, findTime, commit } = useApp(), { T, N, tasks } = b
  const left = tasks.now.filter((t) => !t.done)
  const roll = () => commit(left.map(({ id, ...v }) => [id, { ...v, anchor: v.repeat ? v.anchor || v.date : null, date: plus(T, 1), time: v.repeat ? v.time ?? null : null }]), `Moved ${left.length} to tomorrow`)

  const about = (t: Row) => {
    const r = repeats(t)
    if (!t.done && t.time != null && t.date === T) return cap(r.slice(2)) // Its time is on the right.
    if (t.done) return ''
    if (t.date > T || (t.time != null && t.date === T)) return cap(b.rel(t.date)) + (t.time != null ? ' at ' + clock(t.time) : '') + r
    if (t.date < T) return 'Left over from ' + b.rel(t.date) + r
    return cap(r.slice(2))
  }
  const row = (t: Row) => {
    const small = about(t)
    return (
      <li key={t.id} className={t.done ? 'li done' : 'li'}>
        <input type="checkbox" checked={!!t.done} onChange={() => toggle(t.id)} aria-label={brief(t.name)} />
        <Press className="nm" id={t.id} name={t.name} onClick={() => openId(t.id)}><Linked name={t.name} />{small && <small>{small}</small>}</Press>
        {!t.done && t.time != null && t.date === T && <span className="at">{t.dur ? `${short(t.time)} to ${clock(t.time + t.dur)}` : clock(t.time)}</span>}
        {!t.done && t.date <= T && (t.time == null || t.date < T) && <button className="fit lk" onClick={() => findTime(t.id)} aria-label={`Find time for ${brief(t.name)}`}>Find time</button>}
      </li>
    )
  }
  return (
    <section id="todo" aria-label="To do">
      <div className="head"><h2>To do {left.length > 0 && <span className="q">({left.length})</span>}</h2><button className="plus" aria-label="Add a to-do" title="Add a to-do" onClick={() => open({ is: 'edit', id: null, kind: 'task' })} /></div>
      <ul>{tasks.now.length ? tasks.now.map(row) : <li className="none">Nothing for today. Type “call the garage” and it lands here.</li>}</ul>
      {N >= 17 && left.length > 0 && <button className="lk" onClick={roll}>Move {left.length === 1 ? 'it' : 'all ' + left.length} to tomorrow</button>}
      {tasks.later.length > 0 && <Fold k="later" title={`Later, ${tasks.later.length}`}>{tasks.later.map(row)}</Fold>}
    </section>
  )
}
