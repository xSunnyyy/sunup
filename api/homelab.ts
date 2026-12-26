// Asks the public Uptime Kuma page what is down, because a browser may not ask it directly.
// The page's address is the STATUS_PAGE setting in Vercel, so it stays out of this public repo.
declare const process: { env: Record<string, string | undefined> }

interface Page { publicGroupList: { monitorList: { id: number; name: string }[] }[] }
interface Beats { heartbeatList: Record<string, { status: number }[]> }

const say = (body: object, status = 200, seconds = 0) =>
  Response.json(body, { status, headers: { 'Cache-Control': seconds ? `public, s-maxage=${seconds}` : 'no-store' } })

export async function GET() {
  const at = process.env.STATUS_PAGE?.trim().match(/^(https:\/\/[^/]+)\/status\/([\w-]+)\/?$/)
  if (!at) return say({ error: 'not set up' }, 404)
  const ask = async (path: string) => {
    const r = await fetch(`${at[1]}/api/status-page/${path}`, { signal: AbortSignal.timeout(8000) })
    if (!r.ok) throw new Error(`${r.status}`)
    return r.json()
  }
  try {
    const [page, beats] = await Promise.all([ask(at[2]!) as Promise<Page>, ask(`heartbeat/${at[2]}`) as Promise<Beats>])
    // Newest beat last. 0 is down, 1 up, 2 being retried, 3 maintenance.
    const down = page.publicGroupList.flatMap((g) => g.monitorList).filter((m) => beats.heartbeatList[m.id]?.at(-1)?.status === 0).map((m) => m.name)
    return say({ down: [...new Set(down)] }, 200, 30)
  } catch (e) {
    console.error('Status page did not answer:', e)
    return say({ lost: true }) // The server or its tunnel is down, which is news in itself.
  }
}
