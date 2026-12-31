import { describe, expect, it } from 'vitest'
import { repeats } from './board'
import { parse } from './parse'
import { fits, hits, nextOf, occ } from './repeat'
import { clock, diff, nowIn, plus } from './dates'
import type { Kind } from './types'

const T = '2026-12-25' // Friday, 8 am

// Every case from docs/reference/logic.test.cjs.
const ported: [string, Record<string, unknown>, Kind?][] = [
  ['Haircut thursday 3pm',{kind:'event',name:'Haircut',date:'2026-12-31',time:15}],
  ['lunch w/ Dave thurs',{kind:'event',name:'Lunch w/ Dave',date:'2026-12-31'}],
  ['rent $1500 on the 1st of every month',{kind:'bill',name:'Rent',amount:1500,date:'2027-01-01',repeat:'monthly',dom:1}],
  ['rent 1st of every month',{kind:'bill',name:'Rent',date:'2027-01-01',repeat:'monthly',amount:null}],
  ['Phone bill $85 due the 12th',{kind:'bill',name:'Phone',amount:85,date:'2027-01-12'}],
  ['pay water bill the 14th',{kind:'bill',name:'Water',date:'2027-01-14'}],
  ['water bill 54 due jan 14',{kind:'bill',name:'Water',amount:54,date:'2027-01-14'}],
  ['electric $118.40 due tomorrow',{kind:'bill',name:'Electric',amount:118.4,date:'2026-12-26'}],
  ['netflix $18 monthly',{kind:'bill',name:'Netflix',repeat:'monthly'}],
  ['call the garage',{kind:'task',name:'Call the garage',date:T}],
  ['call insurance friday',{kind:'task',name:'Call insurance',date:'2027-01-01'}],
  ['call mom at 3pm',{kind:'task',dur:.5,name:'Call mom',time:15,date:T}],
  ['3 ideas for the site',{kind:'note',name:'3 ideas for the site'}],
  ['report due friday',{kind:'task',name:'Report',date:'2027-01-01'}],
  ['standup every monday 9:30am for 30 min',{kind:'event',name:'Standup',repeat:'weekly',date:'2026-12-28',time:9.5,dur:.5}],
  ['meeting 3-4:30pm monday',{kind:'event',name:'Meeting',time:15,dur:1.5,date:'2026-12-28'}],
  ['workshop 11-1pm tomorrow',{time:11,dur:2,date:'2026-12-26'}],
  ['dinner tonight',{kind:'event',name:'Dinner',date:T,time:19}],
  ['dinner at 7 saturday',{time:19,kind:'event'}],
  ['coffee with Sam at 4',{time:16,name:'Coffee with Sam',date:T}],
  ['gym at 6am',{time:6,date:'2026-12-26'}],
  ['payday jan 8 every 2 weeks',{kind:'payday',date:'2027-01-08',repeat:'biweekly'}],
  ['next friday review budget',{kind:'task',date:'2027-01-01'}],
  ['trash out in 3 days',{kind:'task',date:'2026-12-28',name:'Trash out'}],
  ['buy 2 lamps',{kind:'task',name:'Buy 2 lamps'}],
  ['The hallway needs a motion light',{kind:'note'}],
  ['new years party dec 31 at 9pm',{kind:'event',date:'2026-12-31',time:21,name:'New years party'}],
  ['dentist 1/14 at 2:15',{kind:'event',date:'2027-01-14',time:14.25,name:'Dentist'}],
  ['!renew domain',{kind:'task',name:'Renew domain'}],
  ['car insurance $142 due the 31st monthly',{kind:'bill',date:'2026-12-31',dom:31,name:'Car insurance'}],
  ['wifi password idea: use the dog',{kind:'note'}],
  ['may need a new router',{kind:'note'}],
  ['meet at 12 main st',{kind:'event'}],
  ['Mortgage 2100',{kind:'bill',amount:2100}],
  ['call the garage',{kind:'note'},'note'],
  ['take out the trash every thursday',{kind:'task',repeat:'weekly',date:'2026-12-31',name:'Take out the trash'}],
  ['water the plants every day',{kind:'task',repeat:'daily',date:T,name:'Water the plants'}],
  ['check email every weekday at 9am',{kind:'task',repeat:'weekdays',time:9,date:T}],
  ['change furnace filter every month',{kind:'task',repeat:'monthly',date:T,dom:25}],
  ['trash every friday',{kind:'task',repeat:'weekly',date:T}],
  ['call mom every sunday',{kind:'task',repeat:'weekly',date:'2026-12-27'}],
  ['payday $2400 jan 8 every 2 weeks',{kind:'payday',amount:2400}],
]
describe('parse, from the prototype', () => {
  it.each(ported)('%s', (raw, want, force) => expect(parse(raw, T, 8, force)).toMatchObject(want))
})

const added: [string, Record<string, unknown>, string?][] = [
  ['payday every other friday', { kind: 'payday', repeat: 'biweekly', date: '2026-12-25' }],
  ['payday $2400 every other friday starting jan 8', { repeat: 'biweekly', date: '2027-01-08', amount: 2400 }],
  ['payday $2400 15th and last day', { kind: 'payday', repeat: 'semimonthly', date: '2026-12-31' }],
  ['payday twice a month', { repeat: 'semimonthly', date: '2026-12-31' }],
  ['party 10pm-1am saturday', { kind: 'event', name: 'Party', date: '2026-12-26', time: 22, dur: 3 }],
  ['party 10-1am saturday', { time: 22, dur: 3 }],
  ['conference march 3-5', { kind: 'event', name: 'Conference', date: '2027-03-03', last: '2027-03-05' }],
  ['trip feb 3 to feb 7', { kind: 'event', name: 'Trip', date: '2027-02-03', last: '2027-02-07' }],
  ['trip dec 30 to jan 2', { date: '2026-12-30', last: '2027-01-02' }],
  ['trip dec 20 to jan 2', { date: '2026-12-20', last: '2027-01-02' }],
  ['trip 2/3-2/7', { kind: 'event', name: 'Trip', date: '2027-02-03', last: '2027-02-07' }],
  ['trip feb 27 - 29', { date: '2028-02-27', last: '2028-02-29' }, '2028-01-05'],
  ['meeting march 3 2-4pm', { name: 'Meeting', date: '2027-03-03', time: 14, dur: 2 }],
  ['dentist jan 14 2028 at 2pm', { name: 'Dentist', date: '2028-01-14', time: 14 }],
  ['rent $1500 on the 31st monthly', { date: '2027-02-28', dom: 31 }, '2027-02-10'],
  ['call bank on the 29th', { date: '2028-02-29' }, '2028-02-20'],
  ['call bank jan 2', { date: '2027-01-02' }, '2026-12-31'],
  ['lunch tomorrow', { date: '2027-01-01' }, '2026-12-31'],
  ["pay $& the $' bill 40 friday", { kind: 'bill' }],
]
describe('parse, added', () => {
  it.each(added)('%s', (raw, want, today) => expect(parse(raw, today ?? T, 8)).toMatchObject(want))
  // T is a Friday.
  it.each<[string, object]>([
    ['daily swim class at 845 monday through thursday', { kind: 'event', name: 'Swim class', time: 8.75, repeat: 'days', days: [1, 2, 3, 4], date: '2026-12-28' }],
    ['swim every mon-thu 8:45am', { name: 'Swim', time: 8.75, days: [1, 2, 3, 4] }],
    ['swim mon-thu 845am', { name: 'Swim', time: 8.75, days: [1, 2, 3, 4] }],
    ['standup every tues and thurs 9am', { name: 'Standup', repeat: 'days', days: [2, 4], date: '2026-12-29' }],
    ['gym every mon, wed and fri 6pm', { name: 'Gym', days: [1, 3, 5], date: T }],
    ['gym every mon, wed and fri 6am', { days: [1, 3, 5], date: '2026-12-28' }],
    ['shift every fri to sun 5pm', { days: [5, 6, 0], date: T }],
    ['water the plants every tue and sat', { kind: 'task', days: [2, 6], date: '2026-12-26' }],
    ['gym every week on mon and wed 6pm', { name: 'Gym', days: [1, 3] }],
    ['trash every friday', { repeat: 'weekly' }],
    ['call mom at 230', { time: 14.5 }],
  ])('%s', (raw, want) => expect(parse(raw, T, 8)).toMatchObject(want))
  it.each<[string, object]>([
    ['buy shoes $80', { kind: 'task', name: 'Buy shoes $80' }],
    ['call bank about $35 fee', { name: 'Call bank about $35 fee' }],
    ['dinner with Sam $50 friday 7pm', { kind: 'event', name: 'Dinner with Sam $50', time: 19 }],
    ['dinner at 730 $50', { name: 'Dinner $50', time: 7.5 }],
    ['read for 30 minutes', { kind: 'task', name: 'Read for 30 minutes' }],
    ['practice guitar for 2 hours tomorrow', { name: 'Practice guitar for 2 hours', date: '2026-12-26' }],
    ['rent $1500 due friday 5pm', { kind: 'bill', name: 'Rent 5pm', amount: 1500 }],
    ['call bob 25/12', { kind: 'task', name: 'Call bob 25/12' }],
    ['pay bob 25/12 $40', { kind: 'bill', name: 'Bob 25/12', amount: 40 }],
    ['call bob at 15pm', { name: 'Call bob at 15pm' }],
    ['dinner tonight for 2 hours', { kind: 'event', name: 'Dinner', time: 19, dur: 2 }],
    ['call mom at 3pm for 20 min', { name: 'Call mom', time: 15, dur: 1 / 3 }],
  ])('keeps the words it has no place for: %s', (raw, want) => expect(parse(raw, T, 8)).toMatchObject(want))
  it('does not take other numbers for a time', () => {
    expect(parse('meet at 200 main st', T, 8).time).toBeUndefined()
    expect(parse('dinner mon', T, 8)).not.toHaveProperty('days')
  })
})

describe('repeats', () => {
  it('falls on the days that were picked', () => {
    const it = { date: '2026-12-28', repeat: 'days' as const, days: [1, 2, 3, 4] }
    expect(occ(it, '2026-12-20', '2027-01-05')).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-04', '2027-01-05'])
    expect(nextOf(it, '2026-12-31')).toBe('2027-01-04')
  })
  it.each([[[1, 2, 3, 4], ', every Mon to Thu'], [[4, 2], ', every Tue and Thu'], [[5, 1, 3], ', every Mon, Wed and Fri'], [[0, 6, 5], ', every Fri to Sun'], [[1, 2, 3, 4, 5], ', every weekday'], [[0, 1, 2, 3, 4, 5, 6], ', every day'], [[3], ', every Wed']])('says %j', (days, says) => expect(repeats({ repeat: 'days', days })).toBe(says))
  it('ports the prototype rules', () => {
    expect(occ({ date: '2027-01-31', repeat: 'monthly', dom: 31 }, '2027-01-01', '2027-05-01')).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30'])
    expect(occ({ date: '2027-01-15', repeat: 'semimonthly' }, '2027-02-01', '2027-03-16')).toEqual(['2027-02-15', '2027-02-28', '2027-03-15'])
    expect(occ({ date: '2027-03-05', repeat: 'biweekly' }, '2027-03-01', '2027-04-03')).toEqual(['2027-03-05', '2027-03-19', '2027-04-02'])
    expect(nextOf({ date: '2026-12-25', anchor: '2026-12-24', repeat: 'weekly' }, '2026-12-25')).toBe('2026-12-31')
    expect(nextOf({ date: '2026-12-25', repeat: 'weekdays' }, '2026-12-25')).toBe('2026-12-28')
    expect(nextOf({ date: '2027-01-31', repeat: 'monthly', dom: 31 }, '2027-01-31')).toBe('2027-02-28')
  })
  it('handles leap years', () => {
    expect(occ({ date: '2028-01-31', repeat: 'monthly', dom: 31 }, '2028-02-01', '2028-03-01')).toEqual(['2028-02-29'])
    expect(occ({ date: '2028-01-31', repeat: 'semimonthly' }, '2028-02-01', '2028-02-29')).toEqual(['2028-02-15', '2028-02-29'])
    expect(occ({ date: '2028-02-29', repeat: 'yearly' }, '2029-01-01', '2032-12-31')).toEqual(['2029-02-28', '2030-02-28', '2031-02-28', '2032-02-29'])
  })
  it('crosses both clock changes and the New Year without slipping', () => {
    expect(plus('2027-03-13', 1)).toBe('2027-03-14')
    expect(plus('2027-03-14', 1)).toBe('2027-03-15')
    expect(plus('2027-11-07', 1)).toBe('2027-11-08')
    expect(diff('2027-03-15', '2027-03-13')).toBe(2)
    expect(diff('2027-11-08', '2027-11-06')).toBe(2)
    expect(occ({ date: '2027-03-07', repeat: 'weekly' }, '2027-03-07', '2027-03-28')).toHaveLength(4)
    expect(occ({ date: '2026-12-18', repeat: 'biweekly' }, '2026-12-18', '2027-01-15')).toEqual(['2026-12-18', '2027-01-01', '2027-01-15'])
    expect(nextOf({ date: '2026-12-31', repeat: 'daily' }, '2026-12-31')).toBe('2027-01-01')
  })
  it('never falls before its start', () => {
    expect(hits({ date: '2027-01-10', repeat: 'daily' }, '2027-01-09')).toBe(false)
    expect(fits({ date: '2027-01-10', repeat: 'daily' }, '2027-01-09')).toBe(true)
  })
})

it('starts an every-weekday event on a weekday', () => expect(parse('lunch every weekday 12:15pm', '2026-12-26', 16)).toMatchObject({ kind: 'event', repeat: 'weekdays', date: '2026-12-28' }))

describe('now in New York', () => {
  it.each([
    ['2026-12-26T04:59:00Z', '2026-12-25', 23 + 59 / 60],
    ['2027-01-01T05:00:00Z', '2027-01-01', 0],
    ['2027-03-14T06:59:00Z', '2027-03-14', 1 + 59 / 60],
    ['2027-03-14T07:00:00Z', '2027-03-14', 3],
    ['2027-11-07T05:30:00Z', '2027-11-07', 1.5],
    ['2027-11-07T06:30:00Z', '2027-11-07', 1.5],
  ])('%s', (iso, day, h) => expect(nowIn(new Date(iso))).toEqual({ T: day, N: h }))
  it('reads clock times', () => expect([0, 12, 14.25, 25].map(clock)).toEqual(['12 am', '12 pm', '2:15 pm', '1 am']))
})
