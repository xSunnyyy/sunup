import { useApp } from '../app'
import { REP } from '../logic/board'
import { cap, clock, plus } from '../logic/dates'
import type { Row } from '../logic/types'
import { Fold } from './Fold'

export function Todo() {
  const { b, open, openId, toggle, findTime, commit } = useApp(), { T, N, tasks } = b
  const left = tasks.now.filter((t) => !t.done)
  const roll = () => commit(left.map(({ id, ...v }) => [id, { ...v, anchor: v.repeat ? v.anchor || v.date : null, date: plus(T, 1), time: v.repeat ? v.time ?? null : null }]), `Moved ${left.length} to tomorrow`)

  const about = (t: Row) => {
    const r = REP[t.repeat || ''] || ''
    if (t.done) return ''
    if (t.date > T || (t.time != null && t.date === T)) return cap(b.rel(t.date)) + (t.time != null ? ' at ' + clock(t.time) : '') + r
    if (t.date < T) return 'Left over from ' + b.rel(t.date) + r
    return cap(r.slice(2))
  }
  const row = (t: Row) => {
    const small = about(t)
    return (
      <li key={t.id} className={t.done ? 'li done' : 'li'}>
        <input type="checkbox" checked={!!t.done} onChange={() => toggle(t.id)} aria-label={t.name} />
        <button className="nm" data-ed={t.id} onClick={() => openId(t.id)}>{t.name}{small && <small>{small}</small>}</button>
        {!t.done && t.date <= T && (t.time == null || t.date < T) && <button className="fit lk" onClick={() => findTime(t.id)} aria-label={`Find time for ${t.name}`}>Find time</button>}
      </li>
    )
  }
  return (
    <section id="todo" aria-label="To do">
      <div className="head"><h2>To do</h2><button className="plus" onClick={() => open({ is: 'edit', id: null, kind: 'task' })}>Add</button></div>
      <ul>{tasks.now.length ? tasks.now.map(row) : <li className="none">Nothing for today. Type “call the garage” and it lands here.</li>}</ul>
      {N >= 17 && left.length > 0 && <button className="lk" onClick={roll}>Move {left.length === 1 ? 'it' : 'all ' + left.length} to tomorrow</button>}
      {tasks.later.length > 0 && <Fold k="later" title={`Later, ${tasks.later.length}`}>{tasks.later.map(row)}</Fold>}
    </section>
  )
}
