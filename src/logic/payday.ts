import { D, plus } from './dates'
import { fits, hits, type Rule } from './repeat'

const nth = (s: string, weekday: number, n: number) => D(s).getUTCDay() === weekday && Math.ceil(+s.slice(8) / 7) === n

/** Federal Reserve bank holidays. One on a Sunday moves to Monday; one on a Saturday is not made up. */
export function bankHoliday(s: string): boolean {
  const md = s.slice(5), m = s.slice(5, 7), fixed = ['01-01', '06-19', '07-04', '11-11', '12-25']
  if (fixed.includes(md)) return true
  if (D(s).getUTCDay() === 1 && fixed.includes(plus(s, -1).slice(5))) return true
  return (m === '01' && nth(s, 1, 3)) || (m === '02' && nth(s, 1, 3)) || (m === '05' && D(s).getUTCDay() === 1 && +s.slice(8) > 24)
    || (m === '09' && nth(s, 1, 1)) || (m === '10' && nth(s, 1, 2)) || (m === '11' && nth(s, 4, 4))
}
export const businessDay = (s: string) => D(s).getUTCDay() % 6 > 0 && !bankHoliday(s)

type Pay = Rule & { early?: boolean }
function lands(p: Pay, s: string, on: (p: Rule, s: string) => boolean) {
  if (!p.early) return on(p, s)
  if (!businessDay(s)) return false
  if (on(p, s)) return true
  for (let d = plus(s, 1); !businessDay(d); d = plus(d, 1)) if (on(p, d)) return true
  return false
}
/** Does the money arrive on this day? */
export const paidOn = (p: Pay, s: string) => lands(p, s, hits)
/** The same, going back before the date that was entered. */
export const paidPattern = (p: Pay, s: string) => lands(p, s, fits)
