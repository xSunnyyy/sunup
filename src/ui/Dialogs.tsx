import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { calm, useApp, useHue, type Dlg } from '../app'
import { DAYS, LABEL } from '../logic/board'
import { D, cap, clock, diff, fmt, pad, plus, span } from '../logic/dates'
import { brief } from '../logic/links'
import type { Item, Kind, Repeat } from '../logic/types'
import { dropLater, dropOne, editLater, editOne } from '../logic/series'
import { site } from '../logic/backup'
import { fits, nextOf } from '../logic/repeat'
import { item, newId, setHide, useStore } from '../store'
import { syncGoogle } from '../sync'
import { Day, Icon } from './Day'
import { Linked } from './Named'
import { Settings } from './Settings'

/** What slides in from the side. The rest opens in the middle. */
export const SIDE: Dlg['is'][] = ['edit', 'peek', 'plan', 'day']

export function Dialogs({ dlg, beside }: { dlg: Dlg | null; beside: boolean }) {
  const { open } = useApp(), ref = useRef<HTMLDialogElement>(null)
  // What was open stays drawn while the panel slides away. Each opening starts afresh, even of the same thing.
  const [kept, keep] = useState<{ d: Dlg; n: number } | null>(null)
  if (dlg && dlg !== kept?.d) keep({ d: dlg, n: (kept?.n ?? 0) + 1 })
  useEffect(() => {
    if (dlg) return
    const t = setTimeout(() => keep(null), calm() ? 0 : 260)
    return () => clearTimeout(t)
  }, [dlg])
  useEffect(() => {
    const el = ref.current!
    if (!dlg) return el.close()
    const free = beside && SIDE.includes(dlg.is)
    if (el.open && el.matches(':modal') === free) el.close()
    if (!el.open) { 
      const was = document.activeElement as HTMLElement | null
      if (!free) el.showModal()
      // A day opened beside the calendar leaves the arrow keys with the calendar, and the panel follows.
      else { el.show(); if (dlg.is === 'day') was?.focus({ preventScroll: true }) }
    }
    else if (dlg.is !== 'day' || !free) el.querySelector<HTMLElement>('input,textarea,button')?.focus() // one dialog led to another
  }, [dlg, beside])
  // The browser closes only a dialog that covers the page on Escape.
  useEffect(() => {
    if (!dlg || !beside) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) open(null) }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [dlg, beside, open])
  const is = kept?.d, side = !!is && SIDE.includes(is.is)
  const label = !dlg ? undefined : dlg.is === 'edit' ? (dlg.id ? 'Edit' : 'Add') : { plan: 'Plan free time', peek: 'Event', day: 'The day', search: 'Search', cals: 'Calendars', settings: 'Settings' }[dlg.is]
  return (
    <dialog id="ed" ref={ref} className={side ? (beside ? 'slide beside' : 'slide') : undefined} aria-label={label} onClose={() => { if (!ref.current!.open) open(null) }}
      onClick={(e) => { if (e.currentTarget.matches(':modal') && (is?.is === 'peek' || is?.is === 'day') && e.target === e.currentTarget) open(null) }}>
      <div className="in">
      {is?.is === 'edit' && <Edit key={kept!.n} {...is} />}
      {is?.is === 'plan' && <Plan key={kept!.n} {...is} />}
      {is?.is === 'peek' && <Peek id={is.id} />}
      {is?.is === 'day' && <><Day /><div className="act"><Close /></div></>}
      {is?.is === 'search' && <Search key={kept!.n} />}
      {is?.is === 'cals' && <Cals />}
      {is?.is === 'settings' && <Settings />}
      </div>
    </dialog>
  )
}

export const Close = ({ children = 'Close' }: { children?: string }) => {
  const { open } = useApp()
  return <button type="button" className={children === 'Close' ? 'ok' : undefined} onClick={() => open(null)}>{children}</button>
}
export const Field = ({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) => <label className={wide ? 'w' : undefined}>{label}{children}</label>

const REPEATS: [Repeat, string][] = [['', 'Never'], ['daily', 'Every day'], ['weekdays', 'Every weekday'], ['days', 'Certain days'], ['weekly', 'Every week'], ['biweekly', 'Every 2 weeks'], ['semimonthly', '15th and last day'], ['monthly', 'Every month'], ['yearly', 'Every year']]
const NAME: Record<Kind, string> = { event: 'event', task: 'task', bill: 'bill', note: 'note', payday: 'payday', goal: 'savings goal', link: 'link' }
const hm = (h?: number | null) => { if (h == null) return ''; const m = Math.round(h * 60); return pad(Math.floor(m / 60) % 24) + ':' + pad(m % 60) }

function Edit({ id, kind: k, at, on }: { id: string | null; kind: Kind; at?: number; on?: string }) {
  const { b, sel, open, show, commit } = useApp()
  // Read once: a change arriving from another tab must not alter the form being typed in.
  const [old] = useState(() => (id ? item(id) : undefined))
  // One date of a repeating bill or event. Saving or deleting it asks how far the change goes.
  const due = (k === 'bill' || k === 'event') && old?.repeat ? on : undefined
  const [days, setDays] = useState(old?.repeat === 'days' ? old.days ?? [] : null)
  const [bad, setBad] = useState(false)
  const [ask, setAsk] = useState<Item | 'delete' | null>(null)
  const v: Item = old ? { ...old, date: due ?? old.date, last: due && old.last ? plus(old.last, diff(due, old.date!)) : old.last } : k === 'goal' || k === 'link' ? { kind: k, name: '' } : { kind: k, name: '', date: k === 'event' ? sel : b.T, time: at ?? null, dur: k === 'task' ? 0.5 : 1, repeat: k === 'bill' ? 'monthly' : k === 'payday' ? 'biweekly' : '' }
  const dur = v.dur || (k === 'task' ? 0.5 : 1), timed = k === 'event' || k === 'task', cash = k === 'bill' || k === 'payday' || k === 'goal', dated = k !== 'note' && k !== 'goal' && k !== 'link'

  function finish(x: Item | 'delete', all: boolean) {
    const args = [id!, old!, due!] as const, y = newId()
    const ok = x === 'delete' ? commit((all ? dropLater : dropOne)(...args), 'Deleted') : commit((all ? editLater : editOne)(...args, x, y), 'Saved')
    if (!ok) return
    open(null)
    if (x !== 'delete' && x.kind === 'event') show(x.date!)
  }
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget, data = new FormData(form), get = (n: string) => (data.has(n) ? String(data.get(n)) : undefined)
    const name = k === 'payday' ? 'Payday' : get('name')!.trim()
    if (!name) return form.querySelector<HTMLElement>('[name=name]')!.focus()
    const url = k === 'link' ? site(/^[a-z]+:/i.test(get('url')!.trim()) ? get('url')!.trim() : 'https://' + get('url')!.trim()) : undefined
    if (k === 'link' && !url) { setBad(true); return form.querySelector<HTMLElement>('[name=url]')!.focus() }
    const { sample: _, ...kept } = old ?? { at: Date.now() }
    const x: Item = { ...kept, kind: (get('kind') as Kind | undefined) ?? k, name, ...(url && { url }) }
    if (dated) {
      const date = x.date = get('date')!
      x.repeat = get('repeat') as Repeat
      x.days = days ?? undefined
      if (days && !days.length) return form.querySelector<HTMLElement>('.days input')!.focus()
      // Start on the first day that was picked. A to-do put off to another day keeps it.
      const same = old?.repeat === x.repeat && `${old.days}` === `${x.days}`
      if (days && !(same && (due || date === v.date)) && !fits({ ...x, date }, date)) x.date = nextOf({ ...x, date }, date)!
      x.dom = x.repeat === 'monthly' ? (v.date === date && old?.dom) || D(date).getUTCDate() : null
      if (old && (old.date !== date || !x.repeat)) { x.anchor = null; x.was = null }
      if (k === 'event' && v.last) {
        // Moving the first day moves the last one with it, unless that was changed too.
        const last = get('last') !== v.last ? get('last')! : plus(v.last, diff(date, v.date!))
        x.last = !get('time') && last > date ? last : null
      }
    }
    if (timed) { const t = get('time'); x.time = t ? +t.slice(0, 2) + +t.slice(3) / 60 : null; x.dur = +get('dur')! }
    const sum = (n: string) => { const a = parseFloat(get(n)!.replace(/[$,\s]/g, '')); return isFinite(a) && a >= 0 ? a : null }
    if (cash) x.amount = sum('amount')
    if (k === 'goal') { x.saved = sum('saved') ?? 0; x.date = get('date') || undefined }
    if (k === 'bill') { x.auto = data.has('auto'); x.paid = x.paid ?? {} }
    if (k === 'payday') x.early = data.has('early')
    if (due) {
      if (x.repeat !== old!.repeat || `${x.days}` !== `${old!.days}`) return finish(x, true) // A new pattern can only mean from here on.
      const says = (i: Item) => [i.name, i.date, i.last ?? '', hm(i.time), i.time == null ? '' : i.dur, i.amount ?? '', !!i.auto].join('|')
      if (says(x) === says(v)) return open(null)
      return setAsk(x)
    }
    if (x.kind === 'task' && !x.date) x.date = b.T
    if (!commit([[id ?? (k === 'payday' ? 'payday' : newId()), x]], 'Saved')) return
    open(null)
    if (x.date && (x.kind === 'event' || (x.kind === 'task' && x.time != null))) show(x.date)
  }
  return <>
    {ask && <>
      <h2>{ask === 'delete' ? 'Delete' : 'Change'} {brief(v.name)}</h2>
      <p className="q" style={{ margin: '4px 0 12px' }}>It repeats. How far should this go?</p>
      <button className="pick" autoFocus onClick={() => finish(ask, false)}>Just this one<small>{k === 'bill' ? 'Due ' + b.rel(due!) : cap(b.rel(due!))}</small></button>
      <button className="pick" onClick={() => finish(ask, true)}>This and later ones<small>Earlier ones stay as they are</small></button>
      <div className="act" style={{ marginTop: 12 }}><button type="button" onClick={() => setAsk(null)}>Back</button></div>
    </>}
    <form onSubmit={save} hidden={!!ask}>
      <h2 className="w">{id ? 'Edit' : 'Add'} {NAME[k]}</h2>
      {k === 'note' && <Field label="Note" wide><textarea name="name" rows={6} defaultValue={v.name} /></Field>}
      {k !== 'note' && k !== 'payday' && <Field label="Name" wide><input name="name" defaultValue={v.name} autoComplete="off" /></Field>}
      {k === 'link' && <><Field label="Address" wide><input name="url" inputMode="url" autoCapitalize="none" spellCheck={false} placeholder="example.com" defaultValue={v.url} autoComplete="off" /></Field>{bad && <p className="w" role="alert">That isn’t a web address. It should look like example.com, and start with https if anything.</p>}</>}
      {id && (k === 'task' || k === 'note') && <Field label="Kind" wide={k === 'note'}><select name="kind" defaultValue={k}><option value="task">To do</option><option value="note">Note</option></select></Field>}
      {dated && <Field label={k === 'bill' ? 'Due' : k === 'payday' ? 'Next payday' : 'Date'}><input type="date" name="date" defaultValue={v.date || b.T} required /></Field>}
      {k === 'event' && v.last && <Field label="Last day"><input type="date" name="last" defaultValue={v.last} required /></Field>}
      {timed && <>
        <Field label="Starts, if any"><input type="time" name="time" defaultValue={hm(v.time)} /></Field>
        <Field label="Length"><select name="dur" defaultValue={dur}>{[...new Set([0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 6, 8, dur])].sort((x, y) => x - y).map((x) => <option key={x} value={x}>{span(x)}</option>)}</select></Field>
      </>}
      {cash && <Field label={k === 'bill' ? 'Amount' : k === 'goal' ? 'Goal' : 'Take-home pay'}><input name="amount" inputMode="decimal" placeholder={k === 'goal' ? '$' : 'Optional'} required={k === 'goal'} defaultValue={v.amount ?? ''} autoComplete="off" /></Field>}
      {k === 'goal' && <><Field label="Saved so far"><input name="saved" inputMode="decimal" placeholder="$0" defaultValue={v.saved ?? ''} autoComplete="off" /></Field><Field label="By, if any" wide><input type="date" name="date" defaultValue={v.date} /></Field></>}
      {dated && <Field label="Repeats"><select name="repeat" defaultValue={v.repeat || ''} onChange={(e) => setDays(e.target.value === 'days' ? old?.days ?? (v.repeat === 'weekdays' ? [1, 2, 3, 4, 5] : [D(e.target.form!.date.value || b.T).getUTCDay()]) : null)}>{REPEATS.map(([r, t]) => <option key={r} value={r}>{t}</option>)}</select></Field>}
      {days && <fieldset className="days w">
        <legend>On</legend>
        {[1, 2, 3, 4, 5, 6, 0].map((d) => <label key={d}><input type="checkbox" checked={days.includes(d)} onChange={() => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort())} />{DAYS[d]}</label>)}
        {!days.length && <p role="alert">Pick at least one day.</p>}
      </fieldset>}
      {k === 'bill' && <label className="ck w"><input type="checkbox" name="auto" defaultChecked={!!v.auto} /> On autopay</label>}
      {k === 'payday' && <label className="ck w"><input type="checkbox" name="early" defaultChecked={!!v.early} /> Paid early when it lands on a weekend or bank holiday</label>}
      <div className="act w">
        {id && <button type="button" onClick={() => { if (due) setAsk('delete'); else if (commit([[id, null]], 'Deleted')) open(null) }}>Delete{v.repeat && k !== 'task' && !due ? ' all' : ''}</button>}
        <Close>Cancel</Close>
        <button className="ok">Save</button>
      </div>
    </form>
  </>
}

function Plan({ from, to }: { from: number; to: number }) {
  const { b, sel, place, open } = useApp(), [dur, setDur] = useState(0.5)
  const list = [...b.tasks.now, ...b.tasks.later].filter((t) => !t.done && t.time == null).slice(0, 8)
  return <>
    <h2>{clock(from)} to {clock(to)} is free</h2>
    <p className="q" style={{ margin: '4px 0 12px' }}>Pick something to do {sel === b.T ? 'then' : 'on ' + fmt(sel, { weekday: 'long' })}.</p>
    <label style={{ gridTemplateColumns: 'auto 1fr', alignItems: 'center', gap: 14, marginBottom: 14 }}>For
      <select value={dur} onChange={(e) => setDur(+e.target.value)}>{[0.5, 1, 1.5, 2].filter((d) => d <= to - from).map((d) => <option key={d} value={d}>{span(d)}</option>)}</select>
    </label>
    {list.map((t) => (
      <button key={t.id} className="pick" onClick={() => { open(null); place(t.id, sel, from, dur) }}>{brief(t.name)}{t.date !== b.T && <small>{t.date < b.T && 'Left over from '}{b.rel(t.date)}</small>}</button>
    ))}
    <button className="pick" onClick={() => open({ is: 'edit', id: null, kind: 'event', at: from })}>Add a new event</button>
    <div className="act" style={{ marginTop: 12 }}><Close>Cancel</Close></div>
  </>
}

const https = (u?: string) => (u && /^https:\/\//.test(u) ? u : undefined)

function Peek({ id }: { id: string }) {
  const { show, open } = useApp(), { cal } = useStore(), hue = useHue(), e = cal.ev.find((x) => x.id === id)
  if (!e) return <><p>This event is no longer on the calendar.</p><div className="act"><Close /></div></>
  const join = https(e.join), link = https(e.link), day = (s: string) => fmt(s, { weekday: 'long', month: 'long', day: 'numeric' })
  return <div className="peek">
    <div className="row"><span className={'tile event ' + hue(id)} aria-hidden="true"><Icon is={join ? 'call' : 'event'} /></span><h2><Linked name={e.name} /></h2></div>
    <dl>
      <dt>When</dt><dd>{day(e.date)}{e.time != null ? `, ${clock(e.time)} to ${clock(e.time + (e.dur ?? 1))}` : `${e.last ? ' to ' + day(e.last) : ''}, all day`}</dd>
      {e.place && <><dt>Where</dt><dd>{e.place}</dd></>}
      <dt>Calendar</dt><dd>From {cal.cals.find((c) => c.id === e.cal)?.name ?? 'Google Calendar'}</dd>
    </dl>
    <div className="act">
      {join && <a href={join} target="_blank" rel="noreferrer">Join the call</a>}
      <button className="lk" onClick={() => { show(e.date); open({ is: 'day' }) }}>See the whole day</button>
      {link && <a href={link} target="_blank" rel="noreferrer">Open in Google</a>}
      <Close />
    </div>
  </div>
}

function Cals() {
  const { cal, hide, conn, link } = useStore()
  return <>
    <h2>Calendars to show</h2>
    {cal.cals.map((c) => <label key={c.id} className="ck"><input type="checkbox" checked={!hide[c.id]} onChange={(e) => setHide(c.id, !e.target.checked)} /><span>{c.name}</span></label>)}
    <div className="act" style={{ marginTop: 10 }}>{conn && <button className="lk" onClick={() => void syncGoogle(true)}>{link === 'busy' ? 'Refreshing' : 'Refresh now'}</button>}<Close /></div>
  </>
}

function Search() {
  const { b, openId } = useApp(), [q, setQ] = useState(''), hits = b.search(q)
  return <>
    <h2 style={{ marginBottom: 12 }}>Search everything</h2>
    <input type="search" autoComplete="off" aria-label="Search notes, to-dos, bills and events" value={q} onChange={(e) => setQ(e.target.value)} />
    <div aria-live="polite">
      {hits?.map((x) => <button key={x.id} className="pick" onClick={() => openId(x.id)}>{brief(x.name)}<small>{LABEL[x.kind]}{x.done && ', done'}{x.date && ', ' + b.rel(x.date)}{x.time != null && ' at ' + clock(x.time)}</small></button>)}
      {hits?.length === 0 && <p className="q" style={{ padding: '14px 0' }}>Nothing matches.</p>}
    </div>
    <div className="act" style={{ marginTop: 12 }}><Close /></div>
  </>
}
