import { afterEach, expect, it } from 'vitest'
import { isZone, nowIn, setZone } from './dates'
import { norm, rezone } from './google'

afterEach(() => setZone('America/New_York'))

it('tells the day and time of the chosen zone', () => {
  const at = new Date('2026-12-26T02:15:00Z')
  expect(nowIn(at)).toEqual({ T: '2026-12-25', N: 21.25 })
  setZone('Asia/Kolkata')
  expect(nowIn(at)).toEqual({ T: '2026-12-26', N: 7.75 })
})
it('moves calendar events there and back, but not all-day ones', () => {
  const e = norm({ id: '1', start: { dateTime: '2026-12-26T02:15:00Z' }, end: { dateTime: '2026-12-26T03:00:00Z' } }, 'c')!
  const day = norm({ id: '2', start: { date: '2026-12-25' }, end: { date: '2026-12-26' } }, 'c')!
  setZone('Europe/London')
  expect(rezone(e)).toMatchObject({ date: '2026-12-26', time: 2.25, dur: 0.75 })
  expect(rezone(day)).toEqual(day)
  setZone('America/New_York')
  expect(rezone(rezone(e))).toEqual(e)
})
it('knows a real zone from a made-up one', () => expect(['Europe/London', 'Mars/Base', '', null].map(isZone)).toEqual([true, false, false, false]))
