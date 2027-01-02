import { createContext, useContext, useState, useSyncExternalStore } from 'react'
import type { Board } from './logic/board'
import type { Item, Kind } from './logic/types'
import { useStore } from './store'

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
  /** The day picked in the calendar. */
  sel: string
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
/** Which color an event takes: its calendar's. Events typed on the board share the first calendar's. */
export function useHue() {
  const { cal } = useStore(), of = new Map(cal.ev.map((e) => [e.id, cal.cals.findIndex((c) => c.id === e.cal)]))
  return (id: string) => 'hue' + (Math.max(0, of.get(id) ?? 0) % 4)
}
export type Tab = 'today' | 'budget'
/** Which page is showing. It is in the address, so Back and a reload keep it. */
export const useTab = (): Tab => useSyncExternalStore((f) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, () => (location.hash === '#budget' ? 'budget' : 'today'))
export const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches
/** Brings the schedule into view when a day was picked and it is off the screen. */
export function scrollToDay() {
  const el = document.getElementById('day')!, r = el.getBoundingClientRect()
  if (r.top < 0 || r.top > innerHeight * 0.7) el.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth' })
}
