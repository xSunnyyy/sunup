import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useApp } from '../app'
import { canSync, leave, signIn, waiting, wake } from '../cloud'
import { clock, deviceZone, fmt, nowIn } from '../logic/dates'
import { SCRIPT } from '../logic/backup'
import type { Place } from '../logic/types'
import { addFile, backupText, disconnect, dropFile, local, patch, restoreBackup, useStore } from '../store'
import { findPlace, syncGoogle, syncWeather } from '../sync'
import { Close, Field } from './Dialogs'

function Account() {
  const { me, dirty } = useStore(), [bad, setBad] = useState(''), [sure, setSure] = useState(false), [busy, setBusy] = useState(false)
  const w = waiting(dirty), changes = `${w.count} ${w.count === 1 ? 'change' : 'changes'}`
  // Fetched now, because some browsers block a sign-in window that opens late.
  useEffect(() => void wake().catch(() => {}), [])
  const enter = async () => { setBusy(true); setBad(await signIn()); setBusy(false) }
  return <>
    <h3>Your account</h3>
    {!me && <p>Sign in to save your board online and see it on your other devices. Only you can open it here, but whoever runs this site could look at it in the database.</p>}
    {me?.out && <p>Sign in again as {me.email} to keep saving online.</p>}
    {me && !me.out && <p role="status">Signed in as {me.email}. {w.count ? `${changes} waiting to be saved online.` : me.joined ? 'Everything is saved online.' : 'Getting your board.'}</p>}
    {w.big.length > 0 && <p>{w.big.join(', ')} {w.big.length > 1 ? 'are' : 'is'} too big to save online, so add it on each device.</p>}
    {sure ? <>
      <p role="alert">{w.count ? `${changes} not saved online yet would be lost. ` : ''}Your board leaves this device and stays online.</p>
      <div className="act" style={{ marginTop: 10 }}><button onClick={() => void leave()}>Sign out{w.count > 0 && ' anyway'}</button><button className="ok" onClick={() => setSure(false)}>Stay signed in</button></div>
    </> : <div className="act" style={{ marginTop: 10 }}>
      {(!me || me.out) && <button className="ok" style={{ marginLeft: 0 }} disabled={busy} onClick={() => void enter()}>Sign in with Google</button>}
      {me && <button onClick={() => setSure(true)}>Sign out</button>}
    </div>}
    {bad && <p role="alert">{bad}</p>}
  </>
}

const city = (z: string) => z.replace(/_/g, ' ')
const zones = (now?: string) => [...new Set([...(Intl.supportedValuesOf?.('timeZone') ?? []), ...(now ? [now] : [])])].sort()

export function Settings() {
  const { b, toast, open } = useApp(), file = useRef<HTMLInputElement>(null), [when, setWhen] = useState(() => local.get('backup', '')), [wrong, setWrong] = useState('')
  const { prefs, conn, link, gcal, files, me } = useStore(), ics = useRef<HTMLInputElement>(null), [no, setNo] = useState('')
  const [found, setFound] = useState<Place[] | 'none' | 'failed' | null>(null), [bad, setBad] = useState('')

  async function town(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const q = String(new FormData(e.currentTarget).get('town')).trim()
    if (!q) return
    try { const r = await findPlace(q); setFound(r.length ? r : 'none') } catch { setFound('failed') }
  }
  function choose(place: Place) {
    patch({ prefs: { ...prefs, place } })
    setFound(null)
    void syncWeather(true)
  }
  async function save() {
    const f = new File([backupText()], `morning-board-${b.T}.json`, { type: 'application/json' })
    // On a phone, the share sheet offers Files and Drive. Where it can't take the file, download it.
    if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [f] })) {
      try { await navigator.share({ files: [f] }) } catch { return } // They closed the sheet.
    } else {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(f)
      a.download = f.name
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 60e3)
    }
    local.set('backup', b.T)
    setWhen(b.T)
  }
  async function load(f?: File) {
    if (!f) return
    try {
      const r = restoreBackup(await f.text())
      if (!r) return setWrong('Not restored. This browser’s storage is full or blocked.')
      open(null)
      toast(`Restored ${r.count} ${r.count === 1 ? 'thing' : 'things'}${r.skipped ? `, skipped ${r.skipped} that couldn’t be read` : ''}`, r.undo)
    } catch { setWrong('That file isn’t a backup of this board.') }
  }
  async function add(f?: File) {
    if (!f) return
    try {
      const r = addFile(f.name, await f.text())
      if (!r) return setNo('Not added. This browser’s storage is full or blocked.')
      setNo(r.unsure ? `Some times in ${r.name} are in a time zone this board doesn’t know. They are shown as if they were yours, so check them.` : '')
      if (!r.unsure) open(null) // The message with Undo is behind this window.
      toast(`${r.again ? 'Updated' : 'Added'} ${r.name}, ${r.count} ${r.count === 1 ? 'event' : 'events'}`, r.undo)
    } catch { setNo('That isn’t a calendar file. It should end in .ics.') }
  }
  function connect(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget), url = String(f.get('url')).trim(), key = String(f.get('key')).trim()
    if (!SCRIPT.test(url)) return setBad('The address should start with https://script.google.com/macros/s/ and end with /exec.')
    if (!key) return setBad('Paste the key from the script’s log.')
    setBad('')
    patch({ conn: { url, key, ...(conn?.shared && { shared: true }) }, link: '' })
    void syncGoogle(true)
  }
  const said = link === 'busy' ? 'Asking Google Calendar.' : link === 'off' ? 'The script refused that key.'
    : link === 'slow' ? 'The script didn’t answer. Check that it is deployed with access for Anyone.'
      : gcal.sample ? '' : `Connected, ${gcal.cals.length} calendars. Updated ${clock(nowIn(new Date(gcal.at)).N)}.`

  return <>
    <h2>Settings</h2>
    {canSync && <Account />}
    <h3>Weather</h3>
    {prefs.place && <p>{prefs.place.name}{!b.weather(b.T) && <span className="q">, no forecast yet</span>}</p>}
    <form onSubmit={(e) => void town(e)}>
      <div className="row"><Field label={prefs.place ? 'Change town' : 'Town or ZIP code'}><input name="town" autoComplete="off" /></Field><button>Find</button></div>
    </form>
    <div aria-live="polite">
      {Array.isArray(found) && found.map((p) => <button key={p.lat + ',' + p.lon} className="pick" onClick={() => choose(p)}>{p.name}</button>)}
      {found === 'none' && <p className="q">No town by that name.</p>}
      {found === 'failed' && <p className="q">Couldn’t look that up. Try again in a minute.</p>}
    </div>
    <p className="q" style={{ fontSize: 15, marginTop: 10 }}>Forecasts by <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>.</p>

    <h3>Time zone</h3>
    <Field label="Show times in">
      <select value={prefs.zone ?? ''} onChange={(e) => { patch({ prefs: { ...prefs, zone: e.target.value || undefined } }); void syncWeather(true); void syncGoogle(true) }}>
        <option value="">This device’s, {city(deviceZone())}</option>
        {zones(prefs.zone).map((z) => <option key={z} value={z}>{city(z)}</option>)}
      </select>
    </Field>
    <p className="q" style={{ fontSize: 15, marginTop: 8 }}>It is {fmt(b.T, { weekday: 'long' })}, {clock(b.N)} there.</p>

    <h3>Google Calendar</h3>
    {conn && <p role="status">{said}</p>}
    {conn && me && <>
      <label className="ck"><input type="checkbox" checked={!!conn.shared} onChange={(e) => patch({ conn: { url: conn.url, key: conn.key, ...(e.target.checked && { shared: true }) }, link: '' })} /> Use this calendar on all my devices</label>
      <p className="q" style={{ fontSize: 15 }}>{conn.shared ? 'The key is saved online. Turning this off takes the calendar away from your other devices.' : 'This saves the key online. Whoever runs this site could use it to read your calendar.'}</p>
    </>}
    {conn && link !== 'off' ? (
      <div className="act"><button onClick={() => void syncGoogle(true)}>Refresh now</button><button onClick={disconnect}>Disconnect{conn.shared && ' on all devices'}</button></div>
    ) : (
      <form onSubmit={connect}>
        <Field label="Script address"><input name="url" type="url" autoComplete="off" defaultValue={conn?.url} required /></Field>
        <Field label="Key"><input name="key" type="password" autoComplete="off" required /></Field>
        {bad && <p role="alert">{bad}</p>}
        <p className="q" style={{ fontSize: 15 }}>{conn?.shared ? 'A new key goes to all your devices.' : 'Both stay on this device.'} <a href="https://github.com/xSunnyyy/sunup#3-google-calendar" target="_blank" rel="noreferrer">How to set it up</a>.</p>
        <div className="act"><button className="ok">Connect</button></div>
      </form>
    )}
    <h3>Outlook or another calendar</h3>
    <p>Add an .ics file. It is a copy, so add it again when your calendar changes. <a href="https://github.com/xSunnyyy/sunup#4-outlook-or-another-calendar" target="_blank" rel="noreferrer">How to get one</a>.</p>
    {files.map((f) => (
      <div key={f.id} className="row" style={{ alignItems: 'center', marginTop: 8 }}>
        <p style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{f.name}<span className="q">, {f.ev.length} {f.ev.length === 1 ? 'event' : 'events'}, added {fmt(f.on, { month: 'short', day: 'numeric' })}</span></p>
        <button aria-label={`Remove ${f.name}`} onClick={() => { open(null); toast(`Removed ${f.name}`, dropFile(f.id)) }}>Remove</button>
      </div>
    ))}
    <div className="act">
      <button onClick={() => ics.current!.click()}>Add a calendar file</button>
      <input ref={ics} type="file" accept=".ics,text/calendar" aria-label="Calendar file" hidden onChange={(e) => { void add(e.target.files?.[0]); e.target.value = '' }} />
    </div>
    {no && <p role="alert">{no}</p>}

    <h3>Backup</h3>
    <p>{me ? 'Your board is saved in this browser and online. A backup file is a copy you keep yourself.' : 'Your to-dos, bills and notes are saved in this browser only.'} {when ? `Last backup ${fmt(when, { month: 'long', day: 'numeric' })}.` : 'There is no backup yet.'}</p>
    <div className="act">
      <button onClick={() => void save()}>Save a backup</button>
      <button onClick={() => file.current!.click()}>Restore from a file</button>
      <input ref={file} type="file" accept=".json,application/json" aria-label="Backup file" hidden onChange={(e) => { void load(e.target.files?.[0]); e.target.value = '' }} />
    </div>
    {wrong && <p role="alert">{wrong}</p>}

    <div className="act" style={{ marginTop: 20 }}><Close /></div>
  </>
}
