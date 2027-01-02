/** Things that overlap go side by side. Each gets its column, and how many columns its group needs. */
export function lanes<E extends { time: number; dur: number }>(ev: E[], least = 0.5): { e: E; at: number; of: number }[] {
  const out: { e: E; at: number; of: number }[] = []
  let group: typeof out = [], ends: number[] = []
  const close = () => { for (const x of group) x.of = ends.length; out.push(...group); group = []; ends = [] }
  for (const e of [...ev].sort((a, b) => a.time - b.time || b.dur - a.dur)) {
    if (ends.length && Math.max(...ends) <= e.time + 1e-6) close()
    const free = ends.findIndex((t) => t <= e.time + 1e-6), at = free < 0 ? ends.length : free
    ends[at] = e.time + Math.max(least, e.dur) // A short one is drawn taller than it is.
    group.push({ e, at, of: 1 })
  }
  close()
  return out
}
