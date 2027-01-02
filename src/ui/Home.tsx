import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { flushSync } from 'react-dom'
import { useApp } from '../app'
import { fmt } from '../logic/dates'
import { inOrder, leftOver, spend } from '../logic/spend'
import { patch, useStore } from '../store'
import { Day } from './Day'
import { Notes } from './Notes'
import { Todo } from './Todo'

/** The first page: today, what there is to do, notes, and the places you go. */
export function Home() {
  return <main id="tab-home"><Day /><div><Quick /><Cash /></div><div><Todo /><Notes /></div></main>
}

/** Links to other sites. Editing lets each one be dragged to its place, or pressed to change it. */
function Quick() {
  const { b: { links }, open, openId } = useApp(), { prefs } = useStore(), [edit, setEdit] = useState(false), on = edit && links.length > 0
  const [held, hold] = useState<{ id: string; ids: string[] } | null>(null), from = useRef<{ id: string; x: number; y: number } | null>(null), list = useRef<HTMLUListElement>(null)
  const rows = inOrder(links, held?.ids ?? prefs.links), ids = rows.map((x) => x.id)
  const moved = (id: string, to: number) => { const a = ids.filter((x) => x !== id); a.splice(to, 0, id); return a }
  const keep = (links: string[]) => patch({ prefs: { ...prefs, links } })
  function drag(e: PointerEvent<HTMLUListElement>) {
    const f = from.current
    if (!f || (!held && Math.hypot(e.clientX - f.x, e.clientY - f.y) < 6)) return
    if (!held) e.currentTarget.setPointerCapture(e.pointerId) // Until it moves it is a press, which opens the link's form.
    const over = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('#quick [data-ed]')?.dataset.ed
    hold({ id: f.id, ids: over && over !== f.id ? moved(f.id, ids.indexOf(over)) : ids })
  }
  function key(e: KeyboardEvent, i: number) {
    const to = i + ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -5, ArrowDown: 5 }[e.key] ?? 0)
    if (to === i) return
    e.preventDefault()
    if (to < 0 || to >= ids.length) return
    const id = ids[i]!
    flushSync(() => keep(moved(id, to)))
    list.current?.querySelector<HTMLElement>(`[data-ed="${id}"]`)?.focus()
  }
  return (
    <section id="quick" className="card" aria-label="Quick access">
      <div className="head"><h2>Quick access</h2>{links.length > 0 && <button className="lk" onClick={() => setEdit(!on)}>{on ? 'Done' : 'Edit'}</button>}</div>
      {on && <p className="q" id="how">Drag to rearrange, or use the arrow keys. Press a link to change it.</p>}
      <ul ref={list} className={on ? 'on' : undefined} onPointerMove={on ? drag : undefined} onPointerUp={() => { if (held) keep(held.ids); from.current = null; hold(null) }} onPointerCancel={() => { from.current = null; hold(null) }}>
        {rows.map((x, i) => {
          const face = <><b aria-hidden="true">{[...x.name][0]!.toUpperCase()}</b><span>{x.name}</span></>
          return <li key={x.id} className={held?.id === x.id ? 'held' : undefined}>{on
            ? <button data-ed={x.id} aria-label={`Edit ${x.name}`} aria-describedby="how" onPointerDown={(e) => { if (e.button === 0) from.current = { id: x.id, x: e.clientX, y: e.clientY } }} onKeyDown={(e) => key(e, i)} onClick={() => openId(x.id)}>{face}</button>
            : <a href={x.url} target="_blank" rel="noreferrer">{face}</a>}</li>
        })}
        {(on || !links.length) && <li><button className="new" onClick={() => open({ is: 'edit', id: null, kind: 'link' })}><b aria-hidden="true">+</b><span>Add a link</span></button></li>}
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
