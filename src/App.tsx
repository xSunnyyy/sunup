import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Ctx, useMedia, useTab, type App as AppCtx, type Dlg } from './app'
import { syncCards, useMine } from './cards'
import { attach } from './cloud'
import { makeBoard } from './logic/board'
import { clock, nowIn, rel } from './logic/dates'
import { nextOf } from './logic/repeat'
import { applyZone, item, put, restore, useStore } from './store'
import { syncGoogle, syncHomelab, syncWeather } from './sync'
import { Dialogs, SIDE } from './ui/Dialogs'
import { Day } from './ui/Day'
import { Dump } from './ui/Dump'
import { Home } from './ui/Home'
import { Scene } from './ui/Scene'
import { Header } from './ui/Header'
import { Budget } from './ui/Budget'
import { Month } from './ui/Month'
import { Status } from './ui/Status'

function useNow(zone?: string) {
  const [now, set] = useState(nowIn)
  useEffect(() => {
    const tick = () => { if (!document.hidden) { applyZone(); const n = nowIn(); set((was) => (was.T === n.T && was.N === n.N ? was : n)) } }
    tick()
    const t = setInterval(tick, 5e3) // So the clock turns with the minute.
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick) }
  }, [zone])
  return now
}

export function App() {
  const { items, cal, feeds, hide, prefs, conn, me, banks } = useStore(), mine = useMine(), has = Object.keys(banks).length > 0, { T, N } = useNow(prefs.zone), small = useMedia('(max-width:1099px)')
  const b = useMemo(() => makeBoard({ items, G: cal, feeds, hide, T, N, hush: prefs.hush }), [items, cal, feeds, hide, T, N, prefs.hush])
  // The clock ticks each minute; each of these decides for itself whether it is time.
  useEffect(() => { void syncWeather(); void syncGoogle(); void syncHomelab() }, [N, prefs.place, conn])
  useEffect(() => void attach(), [N, me?.uid])
  useEffect(() => { void syncCards() }, [N, has, mine])
  // Null means "today", so an open page moves on by itself at midnight.
  const [day, setDay] = useState<string | null>(null)
  const [asked, open] = useState<Dlg | null>(null)
  const [note, setNote] = useState<{ text: string; undo?: () => void } | null>(null)
  const timer = useRef(0)

  const toast = useCallback((text: string, undo?: () => void) => {
    setNote({ text, undo })
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setNote(null), 9e3)
  }, [])

  const sel = day ?? T
  const app: AppCtx = {
    b, small, sel, open, toast,
    show: (s) => setDay(s === T ? null : s),
    openId(id, on) {
      const v = item(id)
      if (v) open({ is: 'edit', id, kind: v.kind, on: v.kind === 'bill' || v.kind === 'event' ? on ?? b.comingUp(id) : undefined })
      else open({ is: 'peek', id })
    },
    commit(changes, message) {
      const back = put(changes)
      if (back) toast(message, () => { if (!restore(back)) toast('Couldn’t undo. This browser isn’t letting the page save.') })
      else toast('Not saved. This browser’s storage is full or blocked.')
      return !!back
    },
    toggle(id, due) {
      const v = item(id)
      if (!v) return
      if (due) {
        const { [due]: was, ...paid } = v.paid ?? {}
        app.commit([[id, { ...v, paid: was ? paid : { ...paid, [due]: T } }]], `${v.name} ${was ? 'not paid' : 'paid'}`)
      } else if (v.repeat && v.date) {
        const next = nextOf({ ...v, date: v.date }, v.date > T ? v.date : T) ?? v.date
        app.commit([[id, { ...v, anchor: v.anchor || v.date, date: next, last: T, ...(v.was ? { ...v.was, was: null } : {}) }]], `Done. Back ${rel(next, T)}`)
      } else app.commit([[id, { ...v, done: v.done ? null : T }]], v.done ? 'Back on the list' : 'Done')
    },
    place(id, s, time, dur) {
      const v = item(id)
      if (!v) return
      const moved = v.repeat ? { anchor: v.anchor || v.date, was: v.was || { time: v.time ?? null, dur: v.dur ?? null } } : {}
      if (app.commit([[id, { ...v, ...moved, date: s, time, dur }]], `${v.name}: ${b.rel(s)} at ${clock(time)}`)) app.show(s)
    },
    findTime(id) {
      const dur = item(id)?.dur || 0.5
      app.place(id, ...b.slot(dur), dur)
    },
  }

  // On a wide screen the calendar page always shows the picked day beside the calendar. What else is opened covers it there.
  const tab = useTab(), first = useRef(true), beside = tab === 'today' && !small, dlg = beside && asked?.is === 'day' ? null : asked
  useEffect(() => { if (first.current) first.current = false; else { scrollTo(0, 0); open(null); setDay(null) } }, [tab])
  const dlgOpen = !!dlg
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (dlgOpen) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); open({ is: 'search' }) }
      const box = document.getElementById('box')
      if (box && e.key === '/' && !e.ctrlKey && !e.metaKey && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName ?? '')) { e.preventDefault(); box.focus() }
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [dlgOpen])

  const panels = <Dialogs dlg={dlg} beside={beside} />

  return (
    <Ctx value={app}>
      {tab === 'home' && <Scene />}
      <div className={`page ${tab}`}>
        <Header tab={tab} />
        {tab === 'home' && <Dump />}
        <Status />
        {tab === 'budget' ? <Budget /> : tab === 'today' ? <main id="tab-today"><Month />{beside && <aside aria-label="The day" inert={!!dlg && SIDE.includes(dlg.is)}><Day /></aside>}{panels}</main> : <Home />}
      </div>
      {tab !== 'today' && panels}
      <div role="status">
        {note && <div id="toast"><span>{note.text}</span>{note.undo && <button onClick={() => { const u = note.undo!; setNote(null); u() }}>Undo</button>}</div>}
      </div>
    </Ctx>
  )
}
