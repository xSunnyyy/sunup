/** Something on the line, and the width its name needs. */
export interface Span { time: number; dur: number; need: number }

/**
 * Where each hour falls on a line `width` wide. Hours are even until a name does not fit. Then the hours under it
 * widen and empty ones narrow, never below `least` an hour. When even that is not enough, the names share what there is.
 */
export function stretch(ev: Span[], lo: number, hi: number, width: number, least = 26): { x: (h: number) => number; tight: boolean } {
  const cuts = [...new Set([lo, hi, ...ev.flatMap((e) => [e.time, e.time + e.dur])])].filter((h) => h >= lo && h <= hi).sort((a, b) => a - b)
  const even = width / (hi - lo)
  const parts = cuts.slice(1).map((to, i) => {
    const from = cuts[i]!
    return { from, to, w: (to - from) * even, busy: ev.some((e) => e.time < to && e.time + e.dur > from) }
  })
  for (const e of [...ev].sort((a, b) => a.dur - b.dur)) {
    const mine = parts.filter((p) => p.from >= e.time && p.to <= e.time + e.dur), have = mine.reduce((n, p) => n + p.w, 0)
    if (have && have < e.need) for (const p of mine) p.w *= e.need / have
  }
  const sum = (busy: boolean) => parts.reduce((n, p) => n + (p.busy === busy ? p.w : 0), 0)
  const busy = sum(true), free = sum(false), floor = Math.min(free, (free / even) * least), tight = busy > width - floor + 0.5
  const room = tight ? width - floor : busy
  for (const p of parts) p.w *= p.busy ? room / busy : (width - room) / free
  const at = [0]
  for (const p of parts) at.push(at.at(-1)! + p.w)
  return {
    tight,
    x(h) {
      const i = Math.max(0, Math.min(parts.length - 1, parts.findIndex((p) => h < p.to) < 0 ? parts.length - 1 : parts.findIndex((p) => h < p.to))), p = parts[i]!
      return at[i]! + ((h - p.from) / (p.to - p.from)) * p.w
    },
  }
}
