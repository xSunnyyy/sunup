import { useState } from 'react'
import { useApp } from '../app'
import { local } from '../store'
import { Linked, Press } from './Named'

export function Notes() {
  const { b: { notes }, open, openId } = useApp(), [all, setAll] = useState(() => !!local.get('allnotes', 0))
  const shown = all ? notes : notes.slice(0, 6)
  return (
    <section id="notes" aria-label="Notes">
      <div className="head"><h2>Notes</h2><button className="plus" aria-label="Add a note" title="Add a note" onClick={() => open({ is: 'edit', id: null, kind: 'note' })} /></div>
      <ul>{shown.length ? shown.map((x) => <li key={x.id}><Press className="nt" id={x.id} name={x.name} onClick={() => openId(x.id)}><Linked name={x.name} /></Press></li>) : <li className="none">Anything that isn’t a task, date or bill lands here.</li>}</ul>
      {shown.length < notes.length && <button className="lk" onClick={() => { local.set('allnotes', 1); setAll(true) }}>Show all {notes.length}</button>}
    </section>
  )
}
