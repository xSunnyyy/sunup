import { expect, it, vi } from 'vitest'
import code from '../../apps-script/Code.gs?raw'

function script(key?: string) {
  const props: Record<string, string> = key ? { KEY: key } : {}, list = vi.fn((id: string, o: { pageToken?: string }) => {
    if (id === 'broken') throw new Error('403')
    return o.pageToken ? { items: [{ id: 'b', start: {}, attendees: [{ self: true, responseStatus: 'declined' }] }] } : { items: [{ id: 'a', summary: 'A', description: 'private', start: {} }], nextPageToken: '2' }
  })
  const run = new Function('Calendar', 'PropertiesService', 'ContentService', 'Utilities', 'console', code + ';return {doPost,newKey}')(
    { CalendarList: { list: () => ({ items: [{ id: 'main', summary: 'Me' }, { id: 'broken', summary: 'Old' }] }) }, Events: { list } },
    { getScriptProperties: () => ({ getProperty: (k: string) => props[k] ?? null, setProperty: (k: string, v: string) => { props[k] = v } }) },
    { MimeType: { JSON: 1 }, createTextOutput: (s: string) => ({ setMimeType: () => s }) },
    { getUuid: () => 'aaaa-bbbb' }, { error() {}, log() {} },
  ) as { doPost: (e: unknown) => string; newKey: () => void }
  return { props, list, newKey: run.newKey, post: (body: string) => JSON.parse(run.doPost({ postData: { contents: body } })) }
}
it('refuses a missing or wrong key without touching the calendar', () => {
  const s = script('right')
  expect(s.post('{"key":"wrong"}')).toEqual({ error: 'key' })
  expect(s.post('{}')).toEqual({ error: 'key' })
  expect(s.post('not json')).toEqual({ error: 'failed' })
  expect(script().post('{}')).toEqual({ error: 'key' }) // no key made yet
  expect(script().post('{"key":null}')).toEqual({ error: 'key' })
  expect(s.list).not.toHaveBeenCalled()
})
it('reads every page, survives one broken calendar, and sends only what the board uses', () => {
  const { cals } = script('right').post('{"key":"right"}')
  expect(cals).toMatchObject([{ id: 'main', name: 'Me', events: [{ id: 'a', declined: false }, { id: 'b', declined: true }] }, { id: 'broken', bad: true }])
  expect(JSON.stringify(cals)).not.toContain('private')
})
it('makes a key', () => {
  const s = script()
  s.newKey()
  expect(s.props.KEY).toBe('aaaabbbbaaaabbbb')
})
