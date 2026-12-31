// Weather and Google Calendar. Both keep the last good answer on the page while they ask again.
import { nowIn, plus, zoneNow } from './logic/dates'
import { norm, type RawEvent } from './logic/google'
import type { Feeds, GCal, Place } from './logic/types'
import { readForecast } from './logic/weather'
import { get, patch } from './store'

const HOUR = 36e5
// By value: another tab saving makes these new objects.
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
let askedOf: unknown = null
const asked = { weather: 0, google: 0, homelab: 0 }

async function json(url: string, init?: RequestInit): Promise<unknown> {
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(60e3) })
  if (!r.ok) throw new Error(`${r.status}`)
  return r.json()
}

export async function findPlace(q: string): Promise<Place[]> {
  const r = await json('https://geocoding-api.open-meteo.com/v1/search?' + new URLSearchParams({ name: q, count: '5', language: 'en' })) as
    { results?: { name: string; admin1?: string; country_code?: string; latitude: number; longitude: number }[] }
  return (r.results ?? []).map((x) => ({ name: [x.name, x.admin1, x.country_code].filter(Boolean).join(', '), lat: x.latitude, lon: x.longitude }))
}

/** At most once an hour, or every ten minutes while it is failing. */
export async function syncWeather(force = false) {
  const { prefs: { place }, feeds } = get(), now = Date.now(), zone = zoneNow()
  if (!place || (!force && ((feeds.weather?.zone === zone && now - (feeds.weather.at ?? 0) < HOUR) || now - asked.weather < HOUR / 6))) return
  asked.weather = now
  try {
    const r = await json('https://api.open-meteo.com/v1/forecast?' + new URLSearchParams({
      latitude: `${place.lat}`, longitude: `${place.lon}`, timezone: zone, forecast_days: '14',
      temperature_unit: 'fahrenheit', wind_speed_unit: 'mph', precipitation_unit: 'inch',
      daily: 'temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,snowfall_sum,wind_gusts_10m_max,weather_code',
      hourly: 'precipitation_probability,weather_code',
    }))
    if (!same(get().prefs.place, place) || zoneNow() !== zone) return // The town or time zone was changed while this was on its way.
    patch({ feeds: { ...get().feeds, weather: { ...readForecast(r as Parameters<typeof readForecast>[0], now), zone } } })
  } catch { /* The last forecast stays. A day it does not cover shows none. */ }
}

/** Every five minutes, or every minute while the status page is not answering. */
export async function syncHomelab() {
  const now = Date.now(), was = get().feeds.homelab
  if (now - asked.homelab < (was?.lost ? HOUR / 61 : HOUR / 12)) return
  asked.homelab = now
  const save = (homelab: Feeds['homelab']) => patch({ feeds: { ...get().feeds, homelab } })
  const updated = new Date(now).toISOString()
  try {
    const r = await fetch('/api/homelab', { signal: AbortSignal.timeout(20e3) })
    if (r.status === 404) { if (was?.live) save(undefined); return } // Not set up, or no longer.
    const a = await r.json() as { down?: string[]; lost?: boolean }
    if (Array.isArray(a.down)) save({ updated, down: a.down, live: true })
    else if (a.lost) save({ updated: was?.live ? was.updated : updated, down: [], live: true, lost: { since: was?.lost?.since ?? updated, times: (was?.lost?.times ?? 0) + 1 } })
    else throw new Error('no answer')
  } catch { if (was?.live) save({ ...was, failed: true }) }
}

/** Every five minutes while the page is open. */
export async function syncGoogle(force = false) {
  const { conn, link } = get(), now = Date.now()
  // A new address or key, typed here or come from another device, is tried at once.
  if (!conn) askedOf = null
  else if (!same(conn, askedOf)) force = true
  if (!conn || link === 'busy' || (!force && (link === 'off' || now - asked.google < HOUR / 12))) return
  asked.google = now
  askedOf = conn
  patch({ link: 'busy' })
  try {
    // text/plain, because Apps Script cannot answer the check a browser sends before a JSON request.
    const r = await json(conn.url, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ key: conn.key }) }) as
      { error?: string; cals?: { id: string; name: string; bad?: boolean; events?: RawEvent[] }[] }
    if (!same(get().conn, conn)) return
    if (r.error === 'key') return patch({ link: 'off' })
    if (!Array.isArray(r.cals)) throw new Error(r.error)
    const { T } = nowIn(), was = get().gcal
    const gcal: GCal = {
      at: now, from: plus(T, -7), to: plus(T, 90), zone: zoneNow(), bad: r.cals.filter((c) => c.bad).length,
      cals: r.cals.map(({ id, name }) => ({ id, name })),
      ev: r.cals.flatMap((c) => (c.bad ? was.ev.filter((e) => e.cal === c.id) : (c.events ?? []).map((e) => norm(e, c.id)).filter((e) => e != null))),
    }
    patch({ gcal, link: '' })
  } catch {
    if (same(get().conn, conn)) patch({ link: 'slow' })
  }
}
