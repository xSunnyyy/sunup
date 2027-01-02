import { expect, test } from 'vitest'
import { lanes } from './lanes'

const at = (time: number, dur: number) => ({ time, dur })
const say = (...ev: { time: number; dur: number }[]) => lanes(ev).map((x) => `${x.e.time}: ${x.at + 1} of ${x.of}`)

test('things that overlap go side by side, and the next group starts over', () => {
  expect(say(at(9, 1), at(10, 1))).toEqual(['9: 1 of 1', '10: 1 of 1'])
  expect(say(at(9, 2), at(10, 1), at(11, 1))).toEqual(['9: 1 of 2', '10: 2 of 2', '11: 1 of 1'])
  // The third fits under the first, in its column.
  expect(say(at(9, 1), at(9.5, 2), at(10, 1))).toEqual(['9: 1 of 2', '9.5: 2 of 2', '10: 1 of 2'])
})
test('a short one leaves room for its words', () => {
  expect(say(at(9, 0.25), at(9.25, 1))).toEqual(['9: 1 of 2', '9.25: 2 of 2'])
})
