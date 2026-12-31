import { useApp } from '../app'
import { waiting } from '../cloud'
import { clock, nowIn, rel } from '../logic/dates'
import { marketStale } from '../logic/market'
import { clearSamples, useStore } from '../store'
import { syncGoogle } from '../sync'

export function Status() {
  const { b, toast, open } = useApp(), { conn, link, gcal, me, dirty, unsaved } = useStore()
  const clear = () => {
    const back = clearSamples()
    toast(back ? 'Examples cleared' : 'Not saved. This browser’s storage is full or blocked.', back ?? undefined)
  }
  const old = conn && gcal.at > 1 && Date.now() - gcal.at > 45 * 60e3 ? nowIn(new Date(gcal.at)) : null
  const wait = me ? waiting(dirty) : null, late = wait?.since && Date.now() - wait.since > 5 * 60e3 ? nowIn(new Date(wait.since)) : null
  const retry = <button className="lk" onClick={() => void syncGoogle(true)}>Retry</button>
  return (
    <div id="stat" role="status">
      {me?.out ? <span>You’re signed out, so changes stay on this device. <button className="lk" onClick={() => open({ is: 'settings' })}>Sign in</button></span>
        : late && <span>Not saved to your account since {late.T === b.T ? '' : rel(late.T, b.T) + ' at '}{clock(late.N)}. Your changes are safe on this device.</span>}
      {unsaved && <span>The last setting you changed wasn’t saved. This browser’s storage is full or blocked.</span>}
      {link === 'off' && <span>Google Calendar refused the key. <button className="lk" onClick={() => open({ is: 'settings' })}>Settings</button></span>}
      {old && link !== 'off' && <span>Calendar last updated {old.T === b.T ? '' : rel(old.T, b.T) + ' at '}{clock(old.N)}. {retry}</span>}
      {!old && link === 'slow' && <span>Google Calendar didn’t answer. {retry}</span>}
      {!!gcal.bad && !old && <span>{gcal.bad > 1 ? `${gcal.bad} calendars` : 'One calendar'} couldn’t be read, so events may be missing.</span>}
      {marketStale(b.T) && <span>Market dates need updating for next year.</span>}
      {b.sample && <span>Showing examples. <button className="lk" onClick={clear}>Clear them</button></span>}
    </div>
  )
}
