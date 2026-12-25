import { describe, expect, it } from 'vitest'
import { makeBoard, type Facts } from './board'
import { norm } from './google'
import { MKT, marketStale } from './market'
import { bankHoliday, businessDay, paidOn } from './payday'
import { occ } from './repeat'
import { dropLater, dropOne, editLater, editOne } from './series'
import { readForecast } from './weather'
import type { Item, Items } from './types'

const T = '2026-12-25'
const board = (o: Partial<Facts> = {}) => makeBoard({ items: {}, G: { at: 0, cals: [], ev: [] }, feeds: {}, hide: {}, T, N: 10, ...o })
const days = (it: Item) => occ({ ...it, date: it.date! }, '2026-01-01', '2027-06-30')

describe('payday on a business day', () => {
  it('knows the bank holidays', () => {
    const of = (y: string) => Array.from({ length: 366 }, (_, i) => new Date(Date.UTC(+y, 0, 1 + i)).toISOString().slice(0, 10)).filter((d) => d.startsWith(y) && bankHoliday(d) && new Date(d).getUTCDay() % 6)
    expect(of('2027')).toEqual(['2027-01-01', '2027-01-18', '2027-02-15', '2027-05-31', '2027-07-05', '2027-09-06', '2027-10-11', '2027-11-11', '2027-11-25'])
    expect(of('2028')).toEqual(['2028-01-17', '2028-02-21', '2028-05-29', '2028-06-19', '2028-07-04', '2028-09-04', '2028-10-09', '2028-11-23', '2028-12-25'])
    expect(businessDay('2027-06-18')).toBe(true) // Juneteenth is on a Saturday: banks stay open that Friday.
  })
  const pay = { date: '2027-01-15', repeat: 'semimonthly' as const, early: true }
  const got = (p: typeof pay, m: string) => Array.from({ length: 31 }, (_, i) => `${m}-${String(i + 1).padStart(2, '0')}`).filter((d) => paidOn(p, d))
  it('moves back over weekends and holidays, never twice', () => {
    expect(got(pay, '2027-05')).toEqual(['2027-05-14', '2027-05-28']) // 15th is a Saturday, 31st is Memorial Day
    expect(got(pay, '2027-02')).toEqual(['2027-02-12', '2027-02-26']) // Presidents' Day, then a Sunday
    expect(got({ ...pay, early: false }, '2027-05')).toEqual(['2027-05-15', '2027-05-31'])
  })
  it('moves the countdown and the headline with it', () => {
    const items: Items = { p: { kind: 'payday', name: 'Payday', date: '2027-01-01', repeat: 'monthly', dom: 1, early: true, amount: 100 }, b: { kind: 'bill', name: 'Rent', date: '2026-12-31', amount: 40, paid: {} } }
    expect(board({ items }).money).toMatchObject({ end: '2026-12-31', sum: 0, left: 100 })
  })
})

describe('changing part of a repeating bill', () => {
  const old: Item = { kind: 'bill', name: 'Rent', date: '2026-11-30', repeat: 'monthly', dom: 31, amount: 100, paid: { '2026-11-30': '2026-11-29', '2027-01-31': '2027-01-20' } }
  const next = { ...old, amount: 150, date: '2027-01-29' }
  it('changes one', () => {
    const [[, a], [, b]] = editOne('x', old, '2027-01-31', next, 'y') as [[string, Item], [string, Item]]
    expect(days(a)).toEqual(['2026-11-30', '2026-12-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31', '2027-06-30'])
    expect(b).toMatchObject({ date: '2027-01-29', repeat: '', amount: 150, paid: { '2027-01-29': '2027-01-20' } })
  })
  it('changes this and later', () => {
    const [[, a], [, b]] = editLater('x', { ...old, skip: ['2027-03-31'] }, '2027-01-31', { ...next, date: '2027-01-31' }, 'y') as [[string, Item], [string, Item]]
    expect(days(a)).toEqual(['2026-11-30', '2026-12-31'])
    expect(a.amount).toBe(100)
    expect(days(b)).toEqual(['2027-01-31', '2027-02-28', '2027-04-30', '2027-05-31', '2027-06-30'])
    expect(b.paid).toEqual({ '2027-01-31': '2027-01-20' })
  })
  it('changes in place from the first one', () => expect(editLater('x', old, '2026-11-30', { ...old, amount: 5 }, 'y')).toMatchObject([['x', { amount: 5 }]]))
  it('removes one, or this and later', () => {
    expect(days(dropOne('x', old, '2026-12-31')[0]![1]!)).not.toContain('2026-12-31')
    expect(days(dropLater('x', old, '2026-12-31')[0]![1]!)).toEqual(['2026-11-30'])
    expect(dropLater('x', old, '2026-11-30')).toEqual([['x', null]])
  })
})

describe('weather', () => {
  const p = Array(24).fill(0), c = Array(24).fill(0)
  p[14] = 70; c[14] = 61; p[15] = 90; c[15] = 73
  const G = { at: 1, cals: [], ev: [{ id: 'a', cal: 'c', name: 'Airport pickup', date: T, time: 14.5, dur: 1 }] }
  const feeds = { weather: { days: {}, hours: { [T]: { p, c } } } }
  it('names the event it will rain on', () => {
    expect(board({ G, feeds }).wet(T)).toBe('Rain likely at 2:30 pm, during Airport pickup')
    expect(board({ G, feeds, N: 15.1 }).wet(T)).toBe('Snow likely at 3 pm, during Airport pickup')
    expect(board({ G, feeds, N: 16 }).wet(T)).toBe('')
  })
  it('reads a forecast', () => {
    const w = readForecast({
      daily: { time: [T, '2026-12-26'], temperature_2m_max: [41.6, null], temperature_2m_min: [30, null], precipitation_probability_max: [80, null], precipitation_sum: [0.2, null], snowfall_sum: [5, null], wind_gusts_10m_max: [44.6, null], weather_code: [73, null] },
      hourly: { time: [T + 'T00:00', T + 'T01:00'], precipitation_probability: [10, null], weather_code: [3, 71] },
    }, 5)
    expect(w.days).toEqual({ [T]: { hi: 41.6, lo: 30, p: 80, gust: 45, type: 'snow', heavy: true } })
    expect(w.hours).toEqual({ [T]: { p: [10, 0], c: [3, 71] } })
  })
})

describe('Google events', () => {
  const ev = (start: string, end: string, more = {}) => norm({ id: '1', summary: 'X', start: { dateTime: start }, end: { dateTime: end }, ...more }, 'c')
  it('puts times in New York', () => expect(ev('2026-12-26T02:15:00Z', '2026-12-26T03:00:00Z')).toMatchObject({ date: T, time: 21.25, dur: 0.75 }))
  it('runs over midnight and over a clock change', () => {
    expect(ev('2026-12-25T22:00:00-05:00', '2026-12-27T01:00:00-05:00')).toMatchObject({ date: T, dur: 27 })
    expect(ev('2027-03-14T01:00:00-05:00', '2027-03-14T04:00:00-04:00')).toMatchObject({ time: 1, dur: 3 })
  })
  it('reads all-day ranges', () => {
    expect(norm({ id: '1', start: { date: T }, end: { date: '2026-12-26' } }, 'c')).not.toHaveProperty('last')
    expect(norm({ id: '1', start: { date: T }, end: { date: '2026-12-28' } }, 'c')).toMatchObject({ name: 'Busy', last: '2026-12-27' })
  })
  it('drops what should not show and frees what should not block', () => {
    expect(ev('2026-12-25T10:00:00Z', '2026-12-25T11:00:00Z', { declined: true })).toBeNull()
    expect(ev('2026-12-25T10:00:00Z', '2026-12-25T11:00:00Z', { eventType: 'workingLocation' })).toBeNull()
    expect(ev('2026-12-25T10:00:00Z', '2026-12-25T11:00:00Z', { transparency: 'transparent' })?.free).toBe(true)
  })
})

it('hides every amount', () => {
  const b = board({ hush: true, items: { p: { kind: 'payday', name: 'Payday', date: '2027-01-01' }, b: { kind: 'bill', name: 'Rent', date: '2026-12-31', amount: 1234, paid: {} } } })
  expect(b.say()).toBe('Nothing on the calendar today. 1 bill is due before payday.')
  expect(b.usd(1234)).toBe('$•••')
})
it('warns in December when next year is missing', () => {
  expect(MKT['2027-11-26']).toBe('US markets close early, 1 pm')
  expect([marketStale('2026-12-25'), marketStale('2027-06-01'), marketStale('2027-12-01'), marketStale('2028-01-05')]).toEqual([false, false, true, true])
})

describe('repeating events', () => {
  const old: Item = { kind: 'event', name: 'Standup', date: '2026-12-28', time: 9.5, dur: 0.25, repeat: 'days', days: [1, 2, 3, 4] }
  const days = (v: Item) => occ({ ...v, date: v.date! }, '2026-12-28', '2027-01-07')
  it('skips one day', () => expect(days(dropOne('x', old, '2026-12-30')[0]![1]!)).toEqual(['2026-12-28', '2026-12-29', '2026-12-31', '2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07']))
  it('moves one day and leaves the rest', () => {
    const [[, a], [, b]] = editOne('x', old, '2026-12-30', { ...old, date: '2027-01-01', time: 11 }, 'y') as [[string, Item], [string, Item]]
    expect(days(a)).not.toContain('2026-12-30')
    expect(days(b)).toEqual(['2027-01-01'])
    expect(b.paid).toBeUndefined()
  })
  it('leaves nothing behind when every earlier day was skipped', () => {
    const skipped = { ...old, skip: ['2026-12-28', '2026-12-29'] }
    expect(dropLater('x', skipped, '2026-12-30')).toEqual([['x', null]])
    expect(editLater('x', skipped, '2026-12-30', { ...skipped, date: '2026-12-30', time: 10 }, 'y')).toHaveLength(1)
  })
  it('knows which day an event began', () => {
    const items = { a: { ...old, time: 23, dur: 2, repeat: 'daily' as const }, b: { kind: 'event' as const, name: 'Trip', date: '2026-12-28', last: '2026-12-30' } }
    const b = makeBoard({ items, G: { at: 0, cals: [], ev: [] }, feeds: {}, hide: {}, T: '2026-12-28', N: 9 })
    expect(b.timed('2026-12-30').map((e) => e.on)).toEqual(['2026-12-29', '2026-12-30'])
    expect(b.whole('2026-12-30')[0]!.on).toBe('2026-12-28')
    expect(b.comingUp('a')).toBe('2026-12-28')
  })
})
