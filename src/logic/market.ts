// One file per year in src/market, each with its sources. Add the next one every December.
const years = import.meta.glob<{ days: Record<string, string> }>('../market/*.json', { eager: true, import: 'default' })
export const MKT: Record<string, string> = Object.assign({}, ...Object.values(years).map((y) => y.days))

/** In December, whether next year's file is missing. At any time, whether this year's is. */
export const marketStale = (T: string) => {
  const has = (y: number) => Object.keys(MKT).some((d) => d.startsWith(`${y}-`)), y = +T.slice(0, 4)
  return !has(y) || (T.slice(5, 7) === '12' && !has(y + 1))
}
