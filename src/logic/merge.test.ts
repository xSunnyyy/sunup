import { describe, expect, it } from 'vitest'
import { join, readConfig, take } from './merge'
import type { Item } from './types'

const bill = (name: string, more: Partial<Item> = {}): Item => ({ kind: 'bill', name, date: '2027-01-10', amount: 10, ...more })
const at = (id: string, v: unknown, t = 5) => ({ key: 'i_' + id, v: v == null ? null : JSON.stringify(v), t })

describe('sync', () => {
  it('takes what the account has, unless a newer change is waiting here', () => {
    const r = [at('a', bill('A')), at('b', bill('B'), 5), at('c', null, 9)]
    expect(take(r, {}).map((x) => x.key)).toEqual(['i_a', 'i_b', 'i_c'])
    expect(take(r, { i_b: 6, i_c: 8 }).map((x) => x.key)).toEqual(['i_a', 'i_c'])
  })
  it('joins two boards without losing anything or doubling what is on both', () => {
    const here = { a: bill('Rent'), b: bill('Water '), c: { kind: 'note', name: 'Mine' } as Item, p: { kind: 'payday', name: 'Payday', date: '2027-01-08' } as Item, x: bill('Example', { sample: true }), z: bill('Same id') }
    expect(join(here, [at('q', bill('water')), at('r', { kind: 'payday', name: 'Payday', date: '2027-01-15' }), at('z', bill('Theirs')), at('c', null)]))
      .toEqual({ drop: ['b', 'p'], send: ['a', 'c'], ticked: [] })
    expect(join(here, []).drop).toEqual([])
  })
  it('keeps what was paid or done on either board', () => {
    const rent = (paid: Item['paid']) => bill('Rent', { repeat: 'monthly', paid }), lamp: Item = { kind: 'task', name: 'Lamp', date: '2027-01-10' }
    const here = { a: rent({ '2027-01-10': '2027-01-09' }), same: rent({ '2027-03-10': '2027-03-01' }), l: { ...lamp, done: '2027-01-11' } }
    const r = join(here, [at('z', rent({ '2027-02-10': '2027-02-10' })), at('same', bill('Rent, renamed', { paid: {} })), at('l', lamp)])
    expect(r).toMatchObject({ drop: ['a'], send: [] })
    expect(Object.fromEntries(r.ticked)).toEqual({
      z: rent({ '2027-01-10': '2027-01-09', '2027-02-10': '2027-02-10' }), same: bill('Rent, renamed', { paid: { '2027-03-10': '2027-03-01' } }), l: here.l,
    })
    expect(join(here, Object.entries(here).map(([id, v]) => at(id, v))).ticked).toEqual([])
  })
  it('reads the settings however they were pasted', () => {
    const want = { apiKey: 'k-1', authDomain: 'x.firebaseapp.com', projectId: 'x', appId: '1:2:web:3' }
    expect(readConfig(`// For Firebase JS SDK v7.20.0 and later\nconst firebaseConfig = {\n  apiKey: "k-1",\n  authDomain: "x.firebaseapp.com",\n  projectId: "x",\n  appId: "1:2:web:3"\n};\nconst app = initializeApp(firebaseConfig);`)).toEqual(want)
    expect(readConfig(JSON.stringify(want))).toEqual(want)
    for (const x of [undefined, '', 'nonsense', 'apiKey: "k"']) expect(readConfig(x)).toBeNull()
  })
})
