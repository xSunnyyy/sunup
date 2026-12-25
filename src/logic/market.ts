// Sources: nyse.com holidays, federalreserve.gov (2027 meetings are tentative), bls.gov release schedules.
// Phase 4 moves this to one JSON file per year.
const CLOSED = 'US markets are closed', EARLY = 'US markets close early, 1 pm'
export const MKT: Record<string, string> = {
  '2026-12-24': EARLY, '2026-12-25': CLOSED, '2027-01-01': CLOSED, '2027-01-18': CLOSED, '2027-02-15': CLOSED,
  '2027-03-26': CLOSED, '2027-05-31': CLOSED, '2027-06-18': CLOSED, '2027-07-05': CLOSED, '2027-09-06': CLOSED,
  '2027-11-25': CLOSED, '2027-11-26': EARLY, '2027-12-24': CLOSED,
}
const releases: [string, string][] = [
  ['Fed decision, 2 pm', '01-27 03-17 04-28 06-09 07-28 09-15 10-27 11-17'],
  ['CPI report, 8:30 am', '01-13 02-11 03-10 04-13 05-12 06-10 07-14 08-11 09-14 10-14 11-10 12-10'],
  ['Jobs report, 8:30 am', '01-08 02-05 03-05 04-02 05-07 06-04 07-02 08-06 09-03 10-08 11-05 12-03'],
]
for (const [what, days] of releases) for (const d of days.split(' ')) {
  const k = '2027-' + d
  MKT[k] = MKT[k] ? `${MKT[k]}, ${what}` : what
}
