import { expect, it } from 'vitest'
import { stretch } from './stretch'

const e = (time: number, dur: number, need: number) => ({ time, dur, need })
const width = (s: ReturnType<typeof stretch>, a: number, b: number) => s.x(b) - s.x(a)

it('keeps hours even while every name fits', () => {
  const s = stretch([e(9, 2, 150)], 7, 21, 1400)
  expect([7, 9, 10, 21].map((h) => Math.round(s.x(h)))).toEqual([0, 200, 300, 1400])
  expect(stretch([], 7, 21, 1400).x(14)).toBeCloseTo(700)
})
it('widens short things and narrows empty hours', () => {
  const s = stretch([e(9.5, 0.5, 160), e(10, 0.5, 120), e(12, 1, 130)], 7, 21, 1280)
  expect([width(s, 9.5, 10), width(s, 10, 10.5), width(s, 12, 13)].map(Math.round)).toEqual([160, 120, 130])
  expect(s.tight).toBe(false)
  expect(width(s, 15, 16)).toBeCloseTo(width(s, 18, 19))
  expect(width(s, 15, 16)).toBeLessThan(91)
  expect(s.x(21)).toBeCloseTo(1280)
})
it('fits things that overlap', () => {
  const s = stretch([e(12, 1, 200), e(12.5, 1, 200), e(12, 0.25, 90)], 7, 21, 1280)
  for (const [a, d, n] of [[12, 1, 200], [12.5, 1, 200], [12, 0.25, 90]] as const) expect(width(s, a, a + d)).toBeGreaterThanOrEqual(n - 0.01)
})
it('shares the line when there is too much for it, in order and to the edge', () => {
  const s = stretch(Array.from({ length: 14 }, (_, i) => e(8 + i * 0.5, 0.5, 200)), 7, 21, 1280), xs = Array.from({ length: 57 }, (_, i) => s.x(7 + i / 4))
  expect(s.tight).toBe(true)
  expect(xs.every((x, i) => !i || x > xs[i - 1]!)).toBe(true)
  expect(xs.at(-1)).toBeCloseTo(1280)
  expect(width(s, 16, 17)).toBeCloseTo(26)
})
it('works with no empty hours at all', () => expect(stretch([e(7, 14, 100)], 7, 21, 1280).x(21)).toBeCloseTo(1280))
