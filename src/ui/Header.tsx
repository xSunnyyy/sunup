import { useState } from 'react'
import { useApp, type Tab } from '../app'
import { fmt, pad } from '../logic/dates'
import { setMode, useStore } from '../store'
import { Linked } from './Named'
import { Icon } from './Day'

const Glyph = ({ d }: { d: string }) => <svg className="gl" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>

export function Header({ tab }: { tab: Tab }) {
  const { b, small, open, toggle, findTime } = useApp(), { mode } = useStore()
  const [skip, setSkip] = useState<string[]>([])
  const wx = b.weather(b.T, true)
  const all = b.nexts(), x = all.find((i) => !skip.includes(i.key)) ?? all[0]
  const other = () => {
    const s = [...skip, x!.key]
    setSkip(all.every((i) => s.includes(i.key)) ? [] : s)
  }
  return (
    <header>
      <div className="top">
        <nav className="tabs" aria-label="Pages"><a href="#home" aria-current={tab === 'home' ? 'page' : undefined}><Glyph d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4.500v-6h-5v6H5a1 1 0 0 1-1-1z" />Home</a><a href="#today" aria-current={tab === 'today' ? 'page' : undefined}><Glyph d="M4 10h16M8 3v4M16 3v4M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z" />Today</a><a href="#budget" aria-current={tab === 'budget' ? 'page' : undefined}><Glyph d="M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h10v3M16 13.500v.1" />Budget</a></nav>
        <span className="tools">
          <button onClick={() => open({ is: 'search' })}><Glyph d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l4.500 4.500" />Search</button>
          <button onClick={() => setMode(mode === 'dark' ? 'light' : 'dark')}><Glyph d={mode === 'dark' ? 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.400 1.400M17.600 17.600L19 19M19 5l-1.400 1.400M6.400 17.600L5 19' : 'M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z'} />{mode === 'dark' ? 'Day' : 'Night'}</button>
          <button className="gear" aria-label="Settings" title="Settings" onClick={() => open({ is: 'settings' })}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" aria-hidden="true">
              <circle cx="12" cy="12" r="5.7" strokeWidth="3.6" />
              <path strokeWidth="4" d={[0, 45, 90, 135].map((a) => { const x = 10.6 * Math.cos(a * Math.PI / 180), y = 10.6 * Math.sin(a * Math.PI / 180); return `M${12 + x} ${12 + y}L${12 + x * 0.6} ${12 + y * 0.6}M${12 - x} ${12 - y}L${12 - x * 0.6} ${12 - y * 0.6}` }).join('')} />
            </svg><span className="wd">Settings</span>
          </button>
        </span>
      </div>
      <div className="when">
        {tab === 'home' && <><p id="hello">Good {b.N < 5 || b.N >= 17 ? 'evening' : b.N < 12 ? 'morning' : 'afternoon'}</p>
          <p id="clock"><b>{Math.floor(b.N + 1e-6) % 12 || 12}:{pad(Math.round(b.N * 60) % 60)}</b> {b.N < 12 ? 'am' : 'pm'}</p></>}
        <span id="date"><span>{fmt(b.T, { weekday: small ? 'short' : 'long' })},</span> {fmt(b.T, { month: 'long', day: 'numeric' })}</span>{' '}
        {wx && <span id="wx">{tab === 'home' && <Icon is={b.rough(b.T) ? 'weather' : 'clear'} size={30} bold={1.4} />}<span>{wx}</span></span>}
      </div>
      <h1 id="say">{tab === 'budget' ? b.sayMoney() : b.say()}</h1>
      {x && tab !== 'budget' && (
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
