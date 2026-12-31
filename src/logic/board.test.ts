import { describe, expect, it } from 'vitest'
import { makeBoard, type Facts } from './board'
import { parse } from './parse'
import { sample } from '../sample'
import type { Item, Items } from './types'

const T = '2026-12-25'
const none = { items: {}, G: { at: 0, cals: [], ev: [] }, feeds: {}, hide: {}, T, N: 10 + 1 / 3 }
const board = (o: Partial<Facts> = {}) => makeBoard({ ...none, ...o })
const items = (...v: Item[]): Items => Object.fromEntries(v.map((x, i) => ['i' + i, x]))
const bill = (o: Partial<Item>): Item => ({ kind: 'bill', name: 'Water', date: T, amount: 50, paid: {}, ...o })

describe('the examples match the reference screenshots', () => {
  const s = sample(T), b = board({ items: s.items, G: s.gcal, feeds: s.feeds })
  it('headline, next and totals', () => {
    expect(b.say()).toBe('You’re free until 1 pm, then Call. Water is overdue.')
    expect(b.nexts()[0]).toMatchObject({ name: 'Pay Water', why: '$54.20, 2 days overdue', ok: 'Paid' })
    expect(b.money.sum).toBeCloseTo(264.2)
    expect(b.money.left).toBeCloseTo(2135.8)
    expect(b.money.rows).toHaveLength(3)
    expect(b.money.after).toHaveLength(4)
    expect(b.weather(T, true)).toBe('42° / 34°, sleet likely')
  })
  it('merges the imported copy, but still shows it when the original calendar is hidden', () => {
    expect(b.timed(T).map((e) => e.name)).toEqual(['Call', 'Airport pickup'])
    expect(board({ G: s.gcal, hide: { main: true } }).timed(T).map((e) => e.id)).toEqual(['g:family|2'])
  })
})

describe('bills', () => {
  it('stay overdue however old they are', () => {
    const b = board({ items: items(bill({ date: '2026-03-02' })) })
    expect(b.money.un).toMatchObject([{ d: '2026-03-02', late: true }])
  })
  it('count autopay as paid once its date passes', () => {
    expect(board({ items: items(bill({ date: '2026-12-01', auto: true, repeat: 'monthly', dom: 1 })) }).money.un.map((r) => r.d)).toEqual(['2027-01-01'])
  })
  it('leave out what is due on payday itself and take overdue bills from this paycheck', () => {
    const b = board({ items: items(
      { kind: 'payday', name: 'Payday', date: '2027-01-01', repeat: 'biweekly', amount: 1000 },
      bill({ date: '2027-01-01', amount: 500 }), bill({ date: '2026-12-31', amount: 100 }),
      bill({ date: '2026-06-01', amount: 30 }), bill({ date: '2026-12-26', amount: null }),
    ) })
    expect(b.money).toMatchObject({ end: '2027-01-01', sum: 130, left: 870, blank: 1 })
  })
})

describe('what is left of the paycheck', () => {
  const pay: Item = { kind: 'payday', name: 'Payday', date: '2027-01-01', repeat: 'biweekly', amount: 1000 }
  const left = (...b: Item[]) => board({ items: items(pay, ...b) }).money.left
  it('does not go up when an old bill is paid from it', () => {
    // This paycheck came on December 18.
    const old = (paid: Item['paid']) => left(bill({ date: '2026-12-10', amount: 300, paid }))
    expect([old({}), old({ '2026-12-10': T }), old({ '2026-12-10': '2026-12-18' }), old({ '2026-12-10': '2026-12-17' })]).toEqual([700, 700, 700, 1000])
  })
  it('is exactly nothing when the bills take all of it', () => {
    const b = [0.11, 33.2, 17.35].map((amount) => bill({ amount }))
    expect(board({ items: items({ ...pay, amount: 50.66 }, ...b) }).money).toMatchObject({ left: 0, sum: 50.66 })
  })
})

describe('the line', () => {
  const party = items({ kind: 'event', name: 'Party', date: T, time: 22, dur: 3 })
  it('carries an event past midnight into the next day', () => {
    const b = board({ items: party })
    expect(b.timed(T)).toMatchObject([{ time: 22, dur: 2, until: 25 }])
    expect(b.timed('2026-12-26')).toMatchObject([{ time: 0, dur: 1, from: 22, cont: true }])
    expect(b.timed('2026-12-27')).toEqual([])
    expect(board({ items: party, T: '2026-12-26', N: 0.5 }).say()).toBe('Party until 1 am.')
  })
  it('ends an event at midnight on its own day', () => {
    expect(board({ items: items({ kind: 'event', name: 'Late', date: T, time: 22, dur: 2 }) }).timed('2026-12-26')).toEqual([])
  })
  it('shows a multi-day event on each of its days', () => {
    const b = board({ items: items(parse('trip dec 30 to jan 2', T, 8)) })
    expect(['2026-12-29', '2026-12-30', '2027-01-01', '2027-01-02', '2027-01-03'].map((d) => b.whole(d).length)).toEqual([0, 1, 1, 1, 0])
  })
  it('finds free time around events, ignoring ones marked free', () => {
    const b = board({ items: items({ kind: 'event', name: 'A', date: T, time: 11, dur: 1 }), G: { at: 1, cals: [], ev: [{ id: 'x', cal: 'c', name: 'B', date: T, time: 13, dur: 2, free: true }] } })
    expect(b.gaps(T, 10.5, 21)).toEqual([[10.5, 11], [12, 21]])
    expect(b.slot(0.5)).toEqual([T, 10.5])
    expect(b.slot(1)).toEqual([T, 12])
    expect(board({ N: 20.9 }).slot(1)).toEqual(['2026-12-26', 8])
  })
  it('warns about an overlap on either side of midnight', () => {
    const b = board({ items: party })
    expect(b.clash({ kind: 'event', name: 'x', date: '2026-12-26', time: 0.5, dur: 1 })).toBe(', overlaps Party')
    expect(b.clash({ kind: 'event', name: 'x', date: T, time: 21, dur: 1 })).toBe('')
  })
})

it('describes tomorrow after 5 pm', () => {
  expect(board({ N: 18, items: items({ kind: 'event', name: 'Gym', date: '2026-12-26', time: 6, dur: 1 }) }).say()).toBe('Nothing else today. Tomorrow starts with Gym at 6 am.')
})
it('finds finished to-dos in search, closest first', () => {
  const b = board({ items: items({ kind: 'task', name: 'Fix lamp', date: '2026-01-01', done: '2026-01-02' }, { kind: 'task', name: 'Lamp again', date: T }) })
  expect(b.search('lamp')!.map((x) => x.name)).toEqual(['Lamp again', 'Fix lamp'])
})
