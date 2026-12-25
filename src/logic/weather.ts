import type { Feeds, WeatherDay } from './types'

/** Open-Meteo's WMO weather codes, in the words the page uses. */
export const falling = (code: number) =>
  (code >= 71 && code <= 77) || code === 85 || code === 86 ? 'snow' : [56, 57, 66, 67].includes(code) ? 'freezing rain' : code >= 95 ? 'thunderstorms' : 'rain'

interface Forecast {
  daily: Record<'temperature_2m_max' | 'temperature_2m_min' | 'precipitation_probability_max' | 'precipitation_sum' | 'snowfall_sum' | 'wind_gusts_10m_max' | 'weather_code', (number | null)[]> & { time: string[] }
  hourly: { time: string[]; precipitation_probability: (number | null)[]; weather_code: (number | null)[] }
}
export function readForecast({ daily: d, hourly: h }: Forecast, at: number): NonNullable<Feeds['weather']> {
  const days: Record<string, WeatherDay> = {}, hours: Record<string, { p: number[]; c: number[] }> = {}
  d.time.forEach((day, i) => {
    const hi = d.temperature_2m_max[i], lo = d.temperature_2m_min[i], code = d.weather_code[i] ?? 0
    if (hi == null || lo == null) return
    days[day] = {
      hi, lo, p: d.precipitation_probability_max[i] ?? 0, gust: Math.round(d.wind_gusts_10m_max[i] ?? 0), type: falling(code),
      heavy: [65, 67, 75, 82, 86].includes(code) || (d.precipitation_sum[i] ?? 0) >= 1 || (d.snowfall_sum[i] ?? 0) >= 4,
    }
  })
  h.time.forEach((t, i) => {
    const o = (hours[t.slice(0, 10)] ??= { p: [], c: [] }), n = +t.slice(11, 13)
    o.p[n] = h.precipitation_probability[i] ?? 0
    o.c[n] = h.weather_code[i] ?? 0
  })
  return { at, days, hours }
}
