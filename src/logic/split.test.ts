import { describe, expect, it } from 'vitest'
import { parse, parseAll, split } from './parse'

const T = '2026-12-25' // a Friday
const say = (text: string, now = 9) => parseAll(text, T, now).map((p) => [p.kind, p.name, p.date?.slice(5), p.time].filter((x) => x != null).join(' '))

describe('several things at once', () => {
  it('sorts an event, a to-do and a note from one line', () => {
    const want = ['event Dinner 12-25 20', 'task Get groceries 12-25', 'note It feels like spring']
    expect(say('dinner at 8pm, need to get groceries, it feels like spring')).toEqual(want)
    expect(say('dinner at 8pm and also need to get groceries, it feels like spring')).toEqual(want)
    expect(say('dinner at 8pm\nneed to get groceries\nit feels like spring')).toEqual(want)
  })
  it('puts a night out in order, past midnight', () => {
    const want = ['event Dinner 12-25 20', 'event Movie 12-25 22', 'event Bar 42 12-26 1']
    expect(say('dinner at 8pm, movie at 10pm, bar 42 at 1am')).toEqual(want)
    expect(say('dinner at 8pm, movie at 10pm and then bar 42 at 1am', 0.5)).toEqual(want)
    expect(say('dinner at 8pm\nmovie at 10pm\nbar 42 at 1am', 0.5)).toEqual(want)
  })
  it('shares the day that was said first', () => {
    expect(say('dinner saturday at 8pm, movie at 10pm, bar 42 at 1am')).toEqual(['event Dinner 12-26 20', 'event Movie 12-26 22', 'event Bar 42 12-27 1'])
    expect(say('dinner friday at 8pm, brunch sunday at 11am')).toEqual(['event Dinner 01-01 20', 'event Brunch 12-27 11'])
  })
  it('does not push an afternoon to-do past dinner to the next day', () => expect(say('dinner at 8pm, call mom at 3pm')).toEqual(['event Dinner 12-25 20', 'task Call mom 12-25 15']))
  it('cuts before a new to-do', () => expect(say('call the garage, buy milk, eggs and bread, text Sam')).toEqual(['task Call the garage 12-25', 'task Buy milk, eggs and bread 12-25', 'task Text Sam 12-25']))
  it.each([
    'buy milk, eggs and bread', 'gym every mon, wed and fri 6pm', 'dinner with Sam, Alex and Jo at 8pm', 'dentist jan 14, 2028 at 2pm', 'payday $2400 15th and last day',
    'payday 15th and 30th', 'call the bank and ask about the fee', 'they were kind, i was tired', 'meeting at 3pm, room 204', 'dinner at 8pm, Luigi’s', 'idea: use the old iPad, fix the stand',
    'shift mon and thu 9am', 'party 10pm-1am saturday', 'wash and fold the laundry', 'the hallway needs a light, and a new switch',
  ])('keeps whole: %s', (x) => expect(split(x)).toEqual([x]))
  it.each<[string, object]>([
    ['need to get groceries', { kind: 'task', name: 'Get groceries' }], ['i also have to call mom at 3pm', { kind: 'task', name: 'Call mom', time: 15 }],
    ['don’t forget the cake tomorrow', { kind: 'task', date: '2026-12-26' }], ['need to pay rent $1500 friday', { kind: 'bill', name: 'Rent', amount: 1500 }],
    ['may need a new router', { kind: 'note' }], ['have dinner at 8pm', { kind: 'event' }],
  ])('%s', (x, want) => expect(parse(x, T, 8)).toMatchObject(want))
})
