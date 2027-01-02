import { expect, it } from 'vitest'
import { readBackup, readItem, writeBackup } from './backup'
import { parse } from './parse'
import type { Items } from './types'

const T = '2026-12-25'
it('brings back exactly what was saved, without the examples', () => {
  const lines = ['rent $1500 on the 31st monthly', 'payday $2400 jan 8 every 2 weeks', 'trip dec 30 to jan 2', 'party 10pm-1am tonight', 'water the plants every day', 'an idea\nwith <b>two</b> lines', 'standup every mon-thu 9am']
  const items: Items = Object.fromEntries(lines.map((l, i) => ['a' + i, JSON.parse(JSON.stringify({ ...parse(l, T, 8), at: i }))]))
  Object.assign(items.a0!, { auto: true, paid: { '2026-12-31': T }, skip: ['2027-01-31'], until: '2027-06-01' })
  Object.assign(items.a4!, { anchor: T, was: { time: null, dur: null }, last: T })
  const prefs = { place: { name: 'X', lat: 1, lon: 2 }, hush: true, zone: 'Europe/London', accounts: ['b', 'a'], links: ['z', 'y'], names: { a: 'Daily' } }, hide = { 'a@b.c': true as const }
  const text = writeBackup({ items: { ...items, s: { kind: 'note', name: 'example', sample: true } }, prefs, hide }, T)
  const back = readBackup(text)
  delete items.a1!.auto
  expect(back).toEqual({ items, prefs, hide, skipped: 0 })
})
it('reads the prototype’s items as they are', () => {
  expect(readBackup('{"x1":{"kind":"task","name":"A","date":"2026-12-25","time":null},"settings":{"kind":"settings","hide":{}}}').items).toEqual({ x1: { kind: 'task', name: 'A', date: T } })
})
it('skips broken items and refuses other files', () => {
  const r = readBackup('{"items":{"ok":{"kind":"note","name":"n","date":5,"evil":1},"b":{"kind":"bill","name":"n","date":"2026-02-30"},"c":{"kind":"zap","name":"n"},"a b":{"kind":"note","name":"n"},"__proto__":{"kind":"note","name":"n"}}}')
  expect(r).toMatchObject({ items: { ok: { kind: 'note', name: 'n' } }, skipped: 4 })
  expect(readBackup('{"items":{},"prefs":{"zone":"Mars/Base"}}').prefs).toEqual({})
  expect(readBackup('{"items":{"a":{"kind":"event","name":"n","date":"2026-12-25","repeat":"days","days":[9,"x"]}}}').items.a).not.toHaveProperty('repeat')
  expect(r.items.ok).toEqual({ kind: 'note', name: 'n' })
  for (const bad of ['', 'hello', '[]', '5', '{}', '{"name":"package","version":"1"}']) expect(() => readBackup(bad)).toThrow()
})

it('a link is kept only with an https address', () => {
  const of = (url: unknown) => readItem({ kind: 'link', name: 'Seeds', url })
  expect(of('https://seeds.example.com/a')?.url).toBe('https://seeds.example.com/a')
  for (const bad of ['javascript:alert(1)', 'http://seeds.example.com', 'seeds', undefined, 7]) expect(of(bad)).toBeNull()
})
