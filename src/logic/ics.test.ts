import { afterEach, describe, expect, it } from 'vitest'
import { setZone } from './dates'
import { readIcs, repeats } from './ics'

afterEach(() => setZone('America/New_York'))

// Made up, in the shape classic Outlook writes: its own zone name, rules from 1601, folded lines.
const zone = `BEGIN:VTIMEZONE
TZID:Eastern Standard Time
BEGIN:STANDARD
DTSTART:16011104T020000
RRULE:FREQ=YEARLY;BYDAY=1SU;BYMONTH=11
TZOFFSETFROM:-0400
TZOFFSETTO:-0500
END:STANDARD
BEGIN:DAYLIGHT
DTSTART:16010311T020000
RRULE:FREQ=YEARLY;BYDAY=2SU;BYMONTH=3
TZOFFSETFROM:-0500
TZOFFSETTO:-0400
END:DAYLIGHT
END:VTIMEZONE
`
const file = (...events: string[]) => `BEGIN:VCALENDAR\nVERSION:2.0\n${zone}${events.map((e) => `BEGIN:VEVENT\n${e}\nEND:VEVENT\n`).join('')}END:VCALENDAR\n`.replace(/\n/g, '\r\n')
const open = (...events: string[]) => readIcs(file(...events), 'c', '2026-12-01', '2027-12-31').ev
const days = (...events: string[]) => open(...events).map((e) => `${e.date} ${e.time ?? 'all day'}`)
const Z = ';TZID=Eastern Standard Time:'

describe('an Outlook file', () => {
  it('reads a meeting', () => {
    const [e] = open(`UID:1\nSUMMARY;LANGUAGE=en-us:Budget\\, part 2\\; and a very\n  long name\nLOCATION:Room 4\nDTSTART${Z}20261228T133000\nDTEND${Z}20261228T144500\nDESCRIPTION:Join: https://teams.microsoft.com/l/meetup-join/19%3aabc/0?x=1\\nThanks\nBEGIN:VALARM\nDESCRIPTION:Reminder\nTRIGGER:-PT15M\nEND:VALARM`)
    expect(e).toMatchObject({ name: 'Budget, part 2; and a very long name', cal: 'c', date: '2026-12-28', time: 13.5, dur: 1.25, place: 'Room 4', join: 'https://teams.microsoft.com/l/meetup-join/19%3aabc/0?x=1' })
  })
  it('keeps clock times over both clock changes', () => expect(days(`UID:1\nSUMMARY:Sync\nDTSTART${Z}20270301T090000\nDTEND${Z}20270301T093000\nRRULE:FREQ=MONTHLY;BYMONTHDAY=1;COUNT=10`).map((d) => d.slice(11))).toEqual(Array(10).fill('9')))
  it('shows it in the board’s zone', () => {
    setZone('Europe/London')
    // London changes its clocks two weeks after New York.
    expect(days(`UID:1\nSUMMARY:Sync\nDTSTART${Z}20270311T090000\nDTEND${Z}20270311T093000\nRRULE:FREQ=WEEKLY;COUNT=4`)).toEqual(['2027-03-11 14', '2027-03-18 13', '2027-03-25 13', '2027-04-01 14'])
  })
  it('skips, moves and cancels single days of a repeat', () => {
    const base = `UID:1\nSUMMARY:Sync\nDTSTART${Z}20261228T090000\nDTEND${Z}20261228T093000\nRRULE:FREQ=WEEKLY;UNTIL=20270201T140000Z;INTERVAL=1;BYDAY=MO\nEXDATE${Z}20270104T090000`
    const moved = `UID:1\nRECURRENCE-ID${Z}20270111T090000\nSUMMARY:Sync late\nDTSTART${Z}20270112T150000\nDTEND${Z}20270112T153000`
    const off = `UID:1\nRECURRENCE-ID${Z}20270118T090000\nSUMMARY:Sync\nSTATUS:CANCELLED\nDTSTART${Z}20270118T090000\nDTEND${Z}20270118T093000`
    const want = ['2026-12-28 9', '2027-01-12 15', '2027-01-25 9', '2027-02-01 9']
    expect(days(base, moved, off).sort()).toEqual(want)
    expect(days(off, moved, base).sort()).toEqual(want)
  })
  it('reads all-day events both ways it writes them', () => {
    expect(open('UID:1\nSUMMARY:Leave\nDTSTART;VALUE=DATE:20261228\nDTEND;VALUE=DATE:20261231')[0]).toMatchObject({ date: '2026-12-28', last: '2026-12-30' })
    const e = open(`UID:1\nSUMMARY:Holiday\nX-MICROSOFT-CDO-ALLDAYEVENT:TRUE\nDTSTART${Z}20261228T000000\nDTEND${Z}20261229T000000`)[0]!
    expect([e.date, e.last, e.time]).toEqual(['2026-12-28', undefined, undefined])
  })
  it('does not let free time block the day', () => expect(open(`UID:1\nSUMMARY:Maybe\nTRANSP:TRANSPARENT\nDTSTART${Z}20261228T090000\nDTEND${Z}20261228T100000`)[0]!.free).toBe(true))
  it('keeps what is under way and drops what is over', () => expect(days(
    'UID:1\nSUMMARY:Long\nDTSTART;VALUE=DATE:20261120\nDTEND;VALUE=DATE:20261205', 'UID:2\nSUMMARY:Old\nDTSTART;VALUE=DATE:20261120\nDTEND;VALUE=DATE:20261121', `UID:3\nSUMMARY:Night\nDTSTART${Z}20261130T220000\nDTEND${Z}20261201T020000`,
  )).toEqual(['2026-11-20 all day', '2026-11-30 22']))
})
describe('other files', () => {
  it('reads UTC, named zones, durations and no zone at all', () => {
    expect(days('UID:1\nDTSTART:20261228T180000Z\nDURATION:PT1H30M', 'UID:2\nDTSTART;TZID="America/Los_Angeles":20261228T090000', 'UID:3\nDTSTART:20261228T090000')).toEqual(['2026-12-28 13', '2026-12-28 12', '2026-12-28 9'])
    expect(open('UID:1\nDTSTART:20261228T180000Z\nDURATION:PT1H30M')[0]).toMatchObject({ name: 'Busy', dur: 1.5 })
  })
  it('says when it had to guess a zone', () => {
    expect(readIcs(file('UID:1\nDTSTART;TZID=Moon Base:20261228T090000'), 'c', '2026-12-01', '2027-01-01')).toMatchObject({ unsure: true, ev: [{ time: 9 }] })
    expect(readIcs(file('UID:1\nDTSTART:20261228T090000'), 'c', '2026-12-01', '2027-01-01').unsure).toBe(false)
  })
  it('refuses what is not a calendar and survives broken events', () => {
    expect(() => readIcs('hello', 'c', '2026-12-01', '2027-01-01')).toThrow()
    expect(open('UID:1\nSUMMARY:No start', 'UID:2\nDTSTART:20261345T990000', '__proto__:x\nUID:3\nDTSTART;VALUE=DATE:20261228\nRRULE:FREQ=DAILY;INTERVAL=0;COUNT=2')).toHaveLength(2)
  })
})
describe('repeats', () => it.each<[string, string, string[]]>([
  ['2026-12-28', 'FREQ=DAILY;INTERVAL=3;COUNT=3', ['2026-12-28', '2026-12-31', '2027-01-03']],
  ['2026-12-30', 'FREQ=WEEKLY;BYDAY=MO,WE;COUNT=3', ['2026-12-30', '2027-01-04', '2027-01-06']],
  ['2026-12-28', 'FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,SU;WKST=SU;COUNT=3', ['2026-12-28', '2027-01-10', '2027-01-11']],
  ['2026-12-08', 'FREQ=MONTHLY;BYDAY=2TU;COUNT=3', ['2026-12-08', '2027-01-12', '2027-02-09']],
  ['2026-12-31', 'FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1;COUNT=3', ['2026-12-31', '2027-01-29', '2027-02-26']],
  ['2026-12-25', 'FREQ=MONTHLY;BYDAY=-1FR;COUNT=2', ['2026-12-25', '2027-01-29']],
  ['2027-01-31', 'FREQ=MONTHLY;BYMONTHDAY=31;COUNT=3', ['2027-01-31', '2027-03-31', '2027-05-31']],
  ['2026-12-31', 'FREQ=MONTHLY;BYMONTHDAY=-1;COUNT=3', ['2026-12-31', '2027-01-31', '2027-02-28']],
  ['2026-11-26', 'FREQ=YEARLY;BYDAY=4TH;BYMONTH=11;COUNT=2', ['2026-11-26', '2027-11-25']],
  ['2024-02-29', 'FREQ=YEARLY;COUNT=2', ['2024-02-29', '2028-02-29']],
])('%s %s', (start, r, want) => expect(repeats(start, r, '2028-12-31')).toEqual(want)))
