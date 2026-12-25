import { D, daysIn, diff, plus, ymd } from './dates'
import { fits, nextOf } from './repeat'
import type { Item, Kind, Repeat } from './types'

const WD = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const MO = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const VERB = /^(call|buy|email|e-mail|fix|order|send|book|renew|pick|clean|text|check|finish|write|return|schedule|ask|move|update|get|print|reply|cancel|submit|review|make|take|drop|wash|mow|install|set|find|look|sign|wrap|pack|plan|prep|water (?:the|my)|charge|replace|test|read|remember|remind|file|start|stop|do|bring|mail|ship|clear|back ?up)\b/i
const EVT = /\b(dinner|lunch|breakfast|brunch|meeting|appointment|appt|party|birthday|flight|game|concert|trip|visit|dentist|doctor|haircut|interview|wedding|gym|demo|standup|movie|class|vacation|holiday)\b/i
const BILL = /\b(bill|rent|mortgage|autopay|subscription|payment|loan|hoa)\b/i
const wd = '(sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:s|nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?)'
const mo = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?'
const nth = '(\\d{1,2})(?:st|nd|rd|th)?'
const to = ' ?(?:-|–|to|through|thru|until) ?'
// "march 3-5" is a range of days, "march 3 - 5pm" is not.
const notTime = '(?! ?(?:[ap]\\.?m\\b|:\\d))'
const MONTH_RANGE = new RegExp(`\\b(?:on |from )?${mo} ${nth}${to}(?:${mo} )?${nth}\\b${notTime}`, 'i')
const SLASH_RANGE = new RegExp(`\\b(?:on |from )?(\\d{1,2})\\/(\\d{1,2})${to}(\\d{1,2})\\/(\\d{1,2})\\b`, 'i')
const MONTH_DAY = new RegExp(`\\b(?:on )?${mo} ${nth}\\b(?:,? (20\\d\\d)\\b)?`, 'i')
const WEEKDAY = new RegExp(`\\b(?:on |this )?(next )?${wd}\\b`, 'i')
const DAYS = new RegExp(`\\bevery (${wd}(?:(?: ?, ?(?:and )?| and | ?& ?| ?\\/ ?)${wd})+)\\b`, 'i')

/** "gym every tue and thu" is two weekly items, because a repeat holds one weekday. */
export function expand(line: string): string[] {
  const m = line.match(DAYS)
  if (!m) return [line]
  return m[1]!.match(new RegExp(wd + '\\b', 'gi'))!.map((d) => line.replace(m[0], 'every ' + d))
}

/** Sorts one typed line into calendar, to do, bill, payday or note. */
export function parse(raw: string, today: string, nowH: number, force?: Kind): Item {
  let s = ' ' + raw.trim() + ' '
  let m: RegExpMatchArray | null
  let date: string | null = null, last: string | null = null, time: number | null = null, dur: number | null = null
  let amount: number | null = null, repeat: Repeat = '', dom: number | null = null, tonight = false
  const take = (re: RegExp) => {
    const x = s.match(re)
    if (x) s = s.replace(x[0], () => ' ')
    return x
  }
  const t = D(today), dow = t.getUTCDay(), Y = t.getUTCFullYear()
  const mk = (y: number, m0: number, d: number) => {
    const first = new Date(Date.UTC(y, m0, 1, 12))
    first.setUTCDate(Math.min(d, daysIn(first.getUTCFullYear(), first.getUTCMonth())))
    return ymd(first)
  }
  const soon = (m0: number, d: number) => (mk(Y, m0, d) < today ? mk(Y + 1, m0, d) : mk(Y, m0, d))
  const month = (x: string) => MO.indexOf(x.slice(0, 3).toLowerCase())

  if ((m = take(/\$ ?(\d[\d,]*(?:\.\d{1,2})?)/))) amount = +m[1]!.replace(/,/g, '')

  if (take(/\b(every ?(other week|2 weeks|two weeks)|bi-?weekly)\b/i)) repeat = 'biweekly'
  else if (take(new RegExp(`\\bevery (?:other|2nd|second) (?=${wd}\\b)`, 'i'))) repeat = 'biweekly'
  else if (take(/\b(every year|yearly|annually)\b/i)) repeat = 'yearly'
  else if (take(/\b(of )?(every|each) month\b|\bmonthly\b/i)) repeat = 'monthly'
  else if (take(/\b(twice a month|semi-?monthly)\b|\b(on )?(the )?15th and (the )?(last( day)?|30th|31st)\b/i)) repeat = 'semimonthly'
  else if (take(/\bevery (?=(sun|mon|tue|wed|thu|fri|sat))/i)) repeat = 'weekly'
  else if (take(/\b(every week|weekly)\b/i)) repeat = 'weekly'
  else if (take(/\b(every (work|week)day|weekdays)\b/i)) repeat = 'weekdays'
  else if (take(/\b(every ?day|daily|each day|every (morning|night|evening))\b/i)) repeat = 'daily'

  if (take(/\b(tonight|this evening)\b/i)) { date = today; tonight = true }
  else if (take(/\btoday\b/i)) date = today
  else if (take(/\b(tomorrow|tmrw|tmw)\b/i)) date = plus(today, 1)
  else if ((m = take(/\bin (\d{1,2}|a) (day|week)s?\b/i))) date = plus(today, (m[1] === 'a' ? 1 : +m[1]!) * (/w/i.test(m[2]!) ? 7 : 1))
  else if (take(/\bnext week\b/i)) date = plus(today, 7)
  else if ((m = take(MONTH_RANGE))) {
    // A range already under way keeps this year's start.
    const a = month(m[1]!), b = m[3] ? month(m[3]) : a, y = mk(b < a ? Y + 1 : Y, b, +m[4]!) < today ? Y + 1 : Y
    date = mk(y, a, +m[2]!)
    last = mk(b < a ? y + 1 : y, b, +m[4]!)
  } else if ((m = s.match(SLASH_RANGE)) && +m[1]! < 13 && +m[3]! < 13) {
    take(SLASH_RANGE)
    const a = +m[1]! - 1, b = +m[3]! - 1, y = mk(b < a ? Y + 1 : Y, b, +m[4]!) < today ? Y + 1 : Y
    date = mk(y, a, +m[2]!)
    last = mk(b < a ? y + 1 : y, b, +m[4]!)
  } else if ((m = take(MONTH_DAY))) date = m[3] ? mk(+m[3], month(m[1]!), +m[2]!) : soon(month(m[1]!), +m[2]!)
  else if ((m = take(/\b(?:on )?(\d{1,2})\/(\d{1,2})\b/))) { if (+m[1]! < 13) date = soon(+m[1]! - 1, +m[2]!) }
  else if ((m = take(/\b(?:on )?(?:the )?(\d{1,2})(?:st|nd|rd|th)\b/i))) {
    dom = Math.min(31, +m[1]!)
    date = mk(Y, t.getUTCMonth(), dom)
    if (date < today) date = mk(Y, t.getUTCMonth() + 1, dom)
  } else if ((m = take(WEEKDAY))) {
    const w = WD.indexOf(m[2]!.slice(0, 3).toLowerCase())
    let n = (w - dow + 7) % 7 || (repeat === 'weekly' || repeat === 'biweekly' ? 0 : 7)
    if (m[1] && (dow + 6) % 7 + n < 7) n += 7
    date = plus(today, n)
  }
  if (last && date && last <= date) last = null

  const hr = (h: string, mi: string | undefined, ap: string | undefined, pm = 0) => +h % 12 + (ap ? (/p/i.test(ap) ? 12 : 0) : pm) + (+(mi ?? 0) || 0) / 60
  // A range of days is all day, so any time in it stays in the name instead of being lost.
  if (!last) {
    if ((m = take(/\b(?:from |at )?(\d{1,2})(?::(\d\d))? ?(am|pm)? ?(?:-|–|to) ?(\d{1,2})(?::(\d\d))? ?(am|pm)\b/i))) {
      const e = hr(m[4]!, m[5], m[6])
      time = hr(m[1]!, m[2], m[3] || m[6])
      if (time >= e && !m[3]) {
        time = hr(m[1]!, m[2], 'am')
        if (time >= e) time += 12 // "10-1am" starts at night
      }
      dur = e > time ? e - time : e === time ? 1 : e + 24 - time
    } else if ((m = take(/\b(?:at )?(\d{1,2})(?::(\d\d))? ?([ap])\.?m\b\.?/i))) { if (+m[1]! < 13 && +m[1]!) time = hr(m[1]!, m[2], m[3]) }
    else if (take(/\b(?:at )?noon\b/i)) time = 12
    else if ((m = take(/\b(?:at )?([01]?\d|2[0-3]):([0-5]\d)\b/))) time = +m[1]! + (+m[1]! < 7 ? 12 : 0) + +m[2]! / 60
    else if ((m = s.match(/\bat (\d{1,2})\b(?!\s*(st|street|ave|%|\.))/i)) && +m[1]! > 0 && +m[1]! < 13) {
      const h = +m[1]!
      take(/\bat (\d{1,2})\b/i)
      time = h % 12 + (h < 7 || h === 12 || tonight || (/\b(dinner|movie|concert|party|drinks|date night)\b/i.test(raw) && h < 12) ? 12 : 0)
    }
    if ((m = take(/\bfor (?:(\d+(?:\.\d)?)|an?|(half an)) ?(h(?:ou)?rs?|min(?:ute)?s?)\b/i))) dur = m[2] ? 0.5 : /^h/i.test(m[3]!) ? +(m[1] || 1) : +(m[1] || 1) / 60
  }

  const line = raw.trim(), verb = VERB.test(line), pay = /^pay\b/i.test(line), bang = /^!/.test(line)
  if (amount == null && (BILL.test(line) || pay || force === 'bill') && (m = take(/\b(\d{2,5}(?:\.\d\d)?)\b/))) amount = +m[1]!

  const kind: Kind = force ||
    (/^(payday|pay ?day|paycheck|i get paid|get paid)\b/i.test(line) && (date || repeat) ? 'payday'
      : (((BILL.test(line) && !verb) || pay) && (date || amount != null)) || (amount != null && (repeat || /\bdue\b/i.test(line)) && !verb) ? 'bill'
      : (time != null && !verb) || (date && (last || EVT.test(line)) && !verb) ? 'event'
      : verb || pay || date || bang || repeat ? 'task' : 'note')

  if (kind === 'bill') s = s.replace(/\b(pay|due|bill|the)\b/gi, ' ').replace(/\bautopay\b/gi, ' ')
  let name = (kind === 'note' ? line : s.replace(/^\s*!/, '').replace(/\s+/g, ' ').trim()
    .replace(/^(on|at|by|the|due|every)\s+/i, '').replace(/(\s+(on|at|by|due|from|for|the|of|every|@))+$/i, '').replace(/[\s,;:-]+$/, '').trim()) || line
  name = name.charAt(0).toUpperCase() + name.slice(1)
  const it: Item = { kind, name }
  if (kind === 'note') return it

  const soonest = time != null && time < nowH ? plus(today, 1) : today
  const base = date || (kind === 'event' || kind === 'task' ? soonest : today)
  it.date = base
  if (repeat) {
    const rule = { date: base, repeat, dom: repeat === 'monthly' ? dom || D(base).getUTCDate() : null }
    it.repeat = repeat
    if (rule.dom) it.dom = rule.dom
    // With no date given, start on a day the pattern allows rather than on today.
    if ((repeat === 'weekdays' && kind === 'task') || (repeat === 'semimonthly' && !date)) if (!fits(rule, base)) it.date = nextOf(rule, base) ?? base
  }
  if (kind === 'event' && tonight && time == null) time = 19
  if ((kind === 'event' || kind === 'task') && time != null) { it.time = time; it.dur = dur || (kind === 'task' ? 0.5 : 1) }
  if (kind === 'event' && last && diff(last, base) > 0) it.last = last
  if (kind === 'bill') { it.amount = amount; it.auto = /\bauto-?pay\b/i.test(line); it.paid = {} }
  if (kind === 'payday') { it.name = 'Payday'; if (amount != null) it.amount = amount }
  return it
}
