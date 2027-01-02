import { D, plus } from './logic/dates'
import type { Feeds, GCal, Item, Items } from './logic/types'

/** The examples in the reference screenshots, placed around today. */
export function sample(T: string): { items: Items; gcal: GCal; feeds: Feeds } {
  const items: Items = {}
  let n = 0
  const add = (v: Item) => { items['sample-' + n] = { ...v, at: 1000 - n++, sample: true } }
  const task = (name: string, day: number) => add({ kind: 'task', name, date: plus(T, day) })
  const bill = (name: string, amount: number, day: number, auto = false) => {
    const date = plus(T, day)
    add({ kind: 'bill', name, amount, date, repeat: 'monthly', dom: D(date).getUTCDate(), auto, paid: {} })
  }
  task('Return the wrong size sweater', -1)
  task('Charge the camera', 0)
  task('Swap the printer filament', 0)
  task('Text the group about Saturday', 0)
  task('Send notes for the Monday meeting', 3)
  task('Back up the photo drive', 5)
  bill('Water', 54.2, -2)
  bill('Internet', 68, 3, true)
  bill('Car insurance', 142, 5)
  bill('Phone', 85, 18)
  add({ kind: 'payday', name: 'Payday', date: plus(T, 7), repeat: 'biweekly', anchor: plus(T, -7), amount: 2400 })
  add({ kind: 'note', name: 'The hallway needs a motion light' })
  add({ kind: 'note', name: 'Idea: use the old iPad as a desk display for this page' })
  add({ kind: 'goal', name: 'Emergency fund', amount: 5000, saved: 1850 })
  add({ kind: 'goal', name: 'New bike', amount: 800, saved: 620 })
  for (const [name, url] of [['YouTube', 'https://www.youtube.com/'], ['GitHub', 'https://github.com/'], ['Gmail', 'https://mail.google.com/'], ['Drive', 'https://drive.google.com/'], ['Reddit', 'https://www.reddit.com/']]) add({ kind: 'link', name: name!, url })
  return {
    items,
    gcal: {
      at: 1, sample: true,
      cals: [{ id: 'main', name: 'Personal' }, { id: 'family', name: 'Family' }],
      ev: [
        { id: 'g:main|1', cal: 'main', name: 'Call', date: T, time: 13, dur: 0.5 },
        { id: 'g:main|2', cal: 'main', name: 'Airport pickup', date: T, time: 15, dur: 1, place: 'Terminal B' },
        { id: 'g:family|2', cal: 'family', name: 'Airport pickup', date: T, time: 15, dur: 1, place: 'Terminal B' },
        { id: 'g:family|3', cal: 'family', name: 'Anna birthday', date: T },
        { id: 'g:family|4', cal: 'family', name: 'Trip', date: plus(T, 2), last: plus(T, 4) },
        { id: 'g:main|5', cal: 'main', name: 'Planning', date: plus(T, 3), time: 10, dur: 1.5 },
      ],
    },
    feeds: {
      sample: true,
      weather: { days: {
        [T]: { hi: 42, lo: 34, p: 60, gust: 12, type: 'sleet' },
        [plus(T, 3)]: { hi: 50, lo: 39, p: 80, gust: 45, heavy: true },
      } },
      homelab: { updated: new Date().toISOString(), down: ['Immich'] },
    },
  }
}
