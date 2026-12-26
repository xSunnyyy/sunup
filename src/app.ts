import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { Board } from './logic/board'
import type { Item, Kind } from './logic/types'

export type Dlg =
  | { is: 'edit'; id: string | null; kind: Kind; at?: number; on?: string }
  | { is: 'plan'; from: number; to: number }
  | { is: 'peek'; id: string }
  | { is: 'search' }
  | { is: 'cals' }
  | { is: 'settings' }

export interface App {
  b: Board
  small: boolean
  /** The day on the line, and the first day of the week list. */
  sel: string
  wk: string
  setWk: (s: string) => void
  show: (s: string) => void
  open: (d: Dlg | null) => void
  /** Opens whatever this id is: an item to edit or a calendar event to look at. `on` is which day of a repeating bill or event. */
  openId: (id: string, on?: string) => void
  /** Saves, then offers to undo. False when the browser refused to save. */
  commit: (changes: [string, Item | null][], message: string) => boolean
  toast: (text: string, undo?: () => void) => void
  toggle: (id: string, due?: string) => void
  place: (id: string, day: string, time: number, dur: number) => void
  findTime: (id: string) => void
}
export const Ctx = createContext<App | null>(null)
export const useApp = () => useContext(Ctx)!

export function useMedia(q: string) {
  const [m] = useState(() => matchMedia(q))
  return useSyncExternalStore((f) => { m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, () => m.matches)
}
/** The width of an element, known before the first paint. */
export function useWidth<E extends HTMLElement>() {
  const ref = useRef<E>(null), [w, setW] = useState(0)
  useLayoutEffect(() => { if (ref.current) setW(ref.current.clientWidth) }, [])
  useEffect(() => {
    if (!ref.current) return
    const o = new ResizeObserver(([e]) => setW(e!.target.clientWidth))
    o.observe(ref.current)
    return () => o.disconnect()
  }, [])
  return [ref, w] as const
}
export const vars = (o: Record<`--${string}`, string | number>) => o as React.CSSProperties
export const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches
/** Brings the line into view when a day was picked from further down the page. */
export function scrollToDay() {
  const el = document.getElementById('day')!, r = el.getBoundingClientRect()
  if (r.top < 0 || r.top > innerHeight * 0.7) el.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth' })
}
