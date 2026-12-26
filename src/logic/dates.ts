// Days are plain YYYY-MM-DD strings. The Date objects here are UTC noon and never
// leave this module's callers, so no device time zone or clock change can shift a day.
export const pad = (n: number) => String(n).padStart(2, '0')
export const D = (s: string) => {
  const [y, m, d] = s.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(y, m - 1, d, 12))
}
export const ymd = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
export const plus = (s: string, n: number) => {
  const d = D(s)
  d.setUTCDate(d.getUTCDate() + n)
  return ymd(d)
}
export const diff = (a: string, b: string) => Math.round((+D(a) - +D(b)) / 864e5)
export const daysIn = (y: number, month0: number) => new Date(Date.UTC(y, month0 + 1, 0)).getUTCDate()

export const deviceZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone
export const isZone = (z: unknown): z is string => { try { return typeof z === 'string' && !!z && !!new Intl.DateTimeFormat('en-US', { timeZone: z }) } catch { return false } }
export const reader = (timeZone: string) => new Intl.DateTimeFormat('en-US', {
  timeZone, hourCycle: 'h23',
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
})
let zone = deviceZone(), parts = reader(zone)
/** The board's time zone. Only the store sets it. */
export const zoneNow = () => zone
export const setZone = (z: string) => { if (z !== zone) { parts = reader(z); zone = z } }
/** Today and the time of day in the board's time zone. */
export function nowIn(d = new Date()): { T: string; N: number } {
  const p = Object.fromEntries(parts.formatToParts(d).map((x) => [x.type, x.value]))
  return { T: `${p.year}-${p.month}-${p.day}`, N: Number(p.hour) + Number(p.minute) / 60 }
}

// ---- wording
export const fmt = (s: string, o: Intl.DateTimeFormatOptions) => D(s).toLocaleDateString('en-US', { ...o, timeZone: 'UTC' })
export const clock = (h: number) => {
  let m = Math.round(h * 60)
  const H = Math.floor(m / 60) % 24
  m %= 60
  return (H % 12 || 12) + (m ? ':' + pad(m) : '') + (H < 12 ? ' am' : ' pm')
}
export const short = (h: number) => clock(h).replace(/ .m/, '')
export const span = (h: number) => {
  const m = Math.round(h * 60)
  return m < 60 ? m + ' min' : m % 60 ? Math.floor(m / 60) + ' hr ' + (m % 60) + ' min' : m / 60 + (m === 60 ? ' hour' : ' hours')
}
export const usd = (n: number) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })
export const cap = (s: string) => (s[0] ?? '').toUpperCase() + s.slice(1)
export function rel(s: string, T: string) {
  const n = diff(s, T)
  return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday'
    : n > 1 && n < 7 ? fmt(s, { weekday: 'long' }) : fmt(s, { weekday: 'short', month: 'short', day: 'numeric' })
}
