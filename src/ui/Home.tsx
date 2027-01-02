import { useState } from 'react'
import { useApp } from '../app'
import { fmt } from '../logic/dates'
import { leftOver, spend } from '../logic/spend'
import { useStore } from '../store'
import { Day } from './Day'
import { Notes } from './Notes'
import { Todo } from './Todo'

/** The first page: today, what there is to do, notes, and the places you go. */
export function Home() {
  return <main id="tab-home"><Day /><div><Quick /><Notes /></div><div><Todo /><Cash /></div></main>
}

/** Links to other sites. Editing turns each one into a way to change it. */
function Quick() {
  const { b: { links }, open, openId } = useApp(), [edit, setEdit] = useState(false), on = edit && links.length > 0
  return (
    <section id="quick" className="card" aria-label="Quick access">
      <div className="head"><h2>Quick access</h2>{links.length > 0 && <button className="lk" onClick={() => setEdit(!on)}>{on ? 'Done' : 'Edit'}</button>}</div>
      <ul>
        {links.map((x) => {
          const face = <><b aria-hidden="true">{[...x.name][0]!.toUpperCase()}</b><span>{x.name}</span></>
          return <li key={x.id}>{on ? <button data-ed={x.id} aria-label={`Edit ${x.name}`} onClick={() => openId(x.id)}>{face}</button> : <a href={x.url} target="_blank" rel="noreferrer">{face}</a>}</li>
        })}
        <li><button className="new" onClick={() => open({ is: 'edit', id: null, kind: 'link' })}><b aria-hidden="true">+</b><span>Add a link</span></button></li>
      </ul>
    </section>
  )
}

function Cash() {
  const { b: { T, money: m, usd } } = useApp(), { cards } = useStore(), { left } = leftOver(m, spend(Object.values(cards), T, m.last, m.counted, m.month))
  if (left == null && !m.un.length) return null
  return (
    <a id="cash" className="card" href="#budget">
      <span>{left == null ? 'Bills due' : left < 0 ? 'Short' : 'Left to spend'}<small>{left != null && m.end ? `until payday, ${fmt(m.end, { weekday: 'short', month: 'short', day: 'numeric' })}` : 'in the next two weeks'}</small></span>
      <b>{usd(left == null ? m.sum : Math.abs(left))}</b>
    </a>
  )
}
