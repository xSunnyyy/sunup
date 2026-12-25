import { useState } from 'react'
import { useApp } from '../app'
import { fmt } from '../logic/dates'
import { setMode, useStore } from '../store'

export function Header() {
  const { b, open, toggle, findTime } = useApp(), { mode } = useStore()
  const [skip, setSkip] = useState<string[]>([])
  const all = b.nexts(), x = all.find((i) => !skip.includes(i.key)) ?? all[0]
  const other = () => {
    const s = [...skip, x!.key]
    setSkip(all.every((i) => s.includes(i.key)) ? [] : s)
  }
  return (
    <header>
      <div className="top">
        <span><span id="date">{fmt(b.T, { weekday: 'long', month: 'long', day: 'numeric' })}</span> <span id="wx" className="q">{b.weather(b.T, true)}</span></span>
        <span className="tools">
          <button className="lk" onClick={() => open({ is: 'search' })}>Search</button>
          <button className="lk" onClick={() => setMode(mode === 'dark' ? 'light' : 'dark')}>{mode === 'dark' ? 'Day' : 'Night'}</button>
        </span>
      </div>
      <h1 id="say">{b.say()}</h1>
      {x && (
        <div id="next">
          <p><span>Do next:</span> <b>{x.name}</b><span>, {x.why}</span></p>
          <button className="fill" onClick={() => toggle(x.id, x.on)}>{x.ok}</button>
          {!x.on && !x.set && <button className="lk" onClick={() => findTime(x.id)}>Find time</button>}
          {all.length > 1 && <button className="lk" onClick={other}>Something else</button>}
        </div>
      )}
    </header>
  )
}
