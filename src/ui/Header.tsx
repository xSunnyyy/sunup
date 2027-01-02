import { useState } from 'react'
import { useApp, type Tab } from '../app'
import { fmt } from '../logic/dates'
import { setMode, useStore } from '../store'
import { Linked } from './Named'

export function Header({ tab }: { tab: Tab }) {
  const { b, small, open, toggle, findTime } = useApp(), { mode } = useStore()
  const [skip, setSkip] = useState<string[]>([])
  const all = b.nexts(), x = all.find((i) => !skip.includes(i.key)) ?? all[0]
  const other = () => {
    const s = [...skip, x!.key]
    setSkip(all.every((i) => s.includes(i.key)) ? [] : s)
  }
  return (
    <header>
      <div className="top">
        <span><span id="date">{fmt(b.T, { weekday: small ? 'short' : 'long', month: 'long', day: 'numeric' })}</span> <span id="wx" className="q">{b.weather(b.T, true)}</span></span>
        <nav className="tabs" aria-label="Pages"><a href="#today" aria-current={tab === 'today' ? 'page' : undefined}>Today</a><a href="#budget" aria-current={tab === 'budget' ? 'page' : undefined}>Budget</a></nav>
        <span className="tools">
          <button className="lk" onClick={() => open({ is: 'search' })}>Search</button>
          <button className="lk" onClick={() => setMode(mode === 'dark' ? 'light' : 'dark')}>{mode === 'dark' ? 'Day' : 'Night'}</button>
          <button className="gear" aria-label="Settings" title="Settings" onClick={() => open({ is: 'settings' })}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" aria-hidden="true">
              <circle cx="12" cy="12" r="5.7" strokeWidth="3.6" />
              <path strokeWidth="4" d={[0, 45, 90, 135].map((a) => { const x = 10.6 * Math.cos(a * Math.PI / 180), y = 10.6 * Math.sin(a * Math.PI / 180); return `M${12 + x} ${12 + y}L${12 + x * 0.6} ${12 + y * 0.6}M${12 - x} ${12 - y}L${12 - x * 0.6} ${12 - y * 0.6}` }).join('')} />
            </svg>
          </button>
        </span>
      </div>
      <h1 id="say">{tab === 'budget' ? b.sayMoney() : b.say()}</h1>
      {x && tab === 'today' && (
        <div id="next">
          <p><span>Do next:</span> <b><Linked name={x.name} /></b><span>, {x.why}</span></p>
          <button className="fill" onClick={() => toggle(x.id, x.on)}>{x.ok}</button>
          {!x.on && !x.set && <button className="lk" onClick={() => findTime(x.id)}>Find time</button>}
          {all.length > 1 && <button className="lk" onClick={other}>Something else</button>}
        </div>
      )}
    </header>
  )
}
