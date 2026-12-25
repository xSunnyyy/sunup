import { afterEach, describe, expect, it, vi } from 'vitest'
import { GET } from '../../api/homelab'
import { makeBoard } from './board'
import type { Feeds } from './types'

describe('the check', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })
  const page = { publicGroupList: [{ monitorList: [{ id: 3, name: 'Blockbuster' }, { id: 2, name: 'Plex' }] }, { monitorList: [{ id: 4, name: 'Homepage' }, { id: 9, name: 'New' }] }] }
  const run = async (last: Record<number, number>, fail = false) => {
    vi.stubEnv('STATUS_PAGE', 'https://kuma.test/status/board')
    vi.stubGlobal('fetch', vi.fn(async (u: string) => {
      if (fail) return new Response('tunnel error', { status: 530 })
      return Response.json(u.endsWith('/heartbeat/board') ? { heartbeatList: Object.fromEntries(Object.entries(last).map(([k, s]) => [k, [{ status: 0 }, { status: s }]])) } : page)
    }))
    return (await GET()).json()
  }
  it('names only what is down now', async () => {
    expect(await run({ 3: 1, 2: 0, 4: 3 })).toEqual({ down: ['Plex'] })
    expect(await run({ 3: 1, 2: 1, 4: 2 })).toEqual({ down: [] })
  })
  it('says when the page itself is gone', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await run({}, true)).toEqual({ lost: true })
  })
  it('does nothing until it is set up', async () => {
    vi.stubEnv('STATUS_PAGE', 'http://192.168.1.5/status/board')
    expect((await GET()).status).toBe(404)
  })
})
describe('the line', () => {
  const now = Date.now(), ago = (h: number) => new Date(now - h * 36e5).toISOString()
  const say = (homelab: Feeds['homelab']) => makeBoard({ items: {}, G: { at: 0, cals: [], ev: [] }, feeds: { homelab }, hide: {}, T: '2020-01-01', N: 9 }).homelab
  it('speaks only when there is something to say', () => {
    expect(say(undefined)).toBe('')
    expect(say({ updated: ago(0), down: [] })).toBe('')
    expect(say({ updated: ago(0), down: ['Plex', 'Homepage'] })).toBe('Homelab down: Plex, Homepage')
    expect(say({ updated: ago(0), down: [], lost: { since: ago(0), times: 1 } })).toBe('')
    expect(say({ updated: ago(0), down: [], lost: { since: ago(0), times: 2 } })).toMatch(/^Homelab unreachable since /)
    expect(say({ updated: ago(0.5), down: [], failed: true })).toBe('')
    expect(say({ updated: ago(2), down: ['Plex'], failed: true })).toMatch(/^Homelab not checked since /)
  })
})
