import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Ctx, useMedia, type App as AppCtx, type Dlg } from './app'
import { makeBoard } from './logic/board'
import { clock, nowIn, rel } from './logic/dates'
import { nextOf } from './logic/repeat'
import { item, put, restore, useStore } from './store'
import { syncGoogle, syncHomelab, syncWeather } from './sync'
import { Day } from './ui/Day'
import { Dialogs } from './ui/Dialogs'
import { Dump } from './ui/Dump'
import { Header } from './ui/Header'
import { Money } from './ui/Money'
import { Notes } from './ui/Notes'
import { Status } from './ui/Status'
import { Todo } from './ui/Todo'
import { Week } from './ui/Week'

function useNow() {
  const [now, set] = useState(nowIn)
  useEffect(() => {
    const tick = () => { if (!document.hidden) set(nowIn()) }
    const t = setInterval(tick, 60e3)
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick) }
  }, [])
  return now
}

export function App() {
  const { items, gcal, feeds, hide, prefs, conn } = useStore(), { T, N } = useNow(), small = useMedia('(max-width:1099px)')
  const b = useMemo(() => makeBoard({ items, G: gcal, feeds, hide, T, N, hush: prefs.hush }), [items, gcal, feeds, hide, T, N, prefs.hush])
  // The clock ticks each minute; each of these decides for itself whether it is time.
  useEffect(() => { void syncWeather(); void syncGoogle(); void syncHomelab() }, [N, prefs.place, conn])
  // Null means "today", so an open page moves on by itself at midnight.
  const [day, setDay] = useState<string | null>(null), [week, setWeek] = useState<string | null>(null)
  const [dlg, open] = useState<Dlg | null>(null)
  const [note, setNote] = useState<{ text: string; undo?: () => void } | null>(null)
  const timer = useRef(0)

  const toast = useCallback((text: string, undo?: () => void) => {
    setNote({ text, undo })
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setNote(null), 9e3)
  }, [])

  const sel = day ?? T, wk = week ?? T
  const app: AppCtx = {
    b, small, sel, wk, open, toast,
    setWk: (s) => setWeek(s === T ? null : s),
    show(s) {
      setDay(s === T ? null : s)
      const n = (Date.parse(s) - Date.parse(wk)) / 864e5
      if (n < 0 || n > 6) setWeek(s === T ? null : s)
    },
    openId(id, on) {
      const v = item(id)
      if (v) open({ is: 'edit', id, kind: v.kind, on: v.kind === 'bill' ? on ?? b.comingUp(id) : undefined })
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

  const dlgOpen = !!dlg
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (dlgOpen) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); open({ is: 'search' }) }
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName ?? '')) { e.preventDefault(); document.getElementById('box')?.focus() }
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [dlgOpen])

  return (
    <Ctx value={app}>
      <Header />
      <Dump />
      <Status />
      <Day />
      <main>
        <div><Todo /><Week /></div>
        <div><Money /><Notes /></div>
      </main>
      <footer><button className="lk" onClick={() => open({ is: 'settings' })}>Settings</button></footer>
      <Dialogs dlg={dlg} />
      <div role="status">
        {note && <div id="toast"><span>{note.text}</span>{note.undo && <button onClick={() => { const u = note.undo!; setNote(null); u() }}>Undo</button>}</div>}
      </div>
    </Ctx>
  )
}
