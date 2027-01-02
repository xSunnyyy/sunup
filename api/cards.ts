// Talks to Plaid, which reads balances and purchases of credit cards and checking accounts. Read only: nothing here can move money.
// It answers one person, the CARDS_OWNER set in Vercel, and keeps nothing. A bank's access token is locked with CARDS_KEY
// and handed to that person's board to keep, so it is useless to anyone without this server and their sign-in.
declare const process: { env: Record<string, string | undefined> }

const say = (body: object, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
class No extends Error { constructor(readonly status: number, readonly code: string) { super(code) } }

function setup() {
  const e = process.env, get = (k: string) => e[k]?.trim() ?? ''
  const project = e.VITE_FIREBASE?.match(/["']?\bprojectId["']?\s*:\s*["']([\w-]+)["']/)?.[1]
  const s = { project, id: get('PLAID_CLIENT_ID'), secret: get('PLAID_SECRET'), owner: get('CARDS_OWNER').toLowerCase(), key: get('CARDS_KEY'), host: `https://${get('PLAID_ENV').toLowerCase() === 'sandbox' ? 'sandbox' : 'production'}.plaid.com` }
  if (!s.project || !s.id || !s.secret || !s.owner || s.key.length < 24) throw new No(404, 'not set up')
  return s
}
type Setup = ReturnType<typeof setup>

const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const text = new TextEncoder()

/** Checks Firebase's signature on the sign-in, and that it is the owner's. Returns their user id. */
async function who(req: Request, { project, owner }: Setup): Promise<string> {
  const [h, p, s, more] = (req.headers.get('authorization') ?? '').replace(/^Bearer /, '').split('.')
  let head: { alg?: string; kid?: string }, c: { aud?: string; iss?: string; sub?: string; exp?: number; iat?: number; email?: string; email_verified?: boolean }, sig: Uint8Array<ArrayBuffer>
  try {
    if (!h || !p || !s || more) throw new Error()
    const json = (x: string) => JSON.parse(new TextDecoder().decode(bytes(x))) as never
    head = json(h); c = json(p); sig = bytes(s)
  } catch { throw new No(401, 'sign in') }
  const now = Date.now() / 1000
  if (head.alg !== 'RS256' || c.aud !== project || c.iss !== `https://securetoken.google.com/${project}` || !c.sub || !(c.exp! > now) || !(c.iat! < now + 300)) throw new No(401, 'sign in')
  const r = await fetch('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com', { signal: AbortSignal.timeout(8000) })
  const jwk = ((await r.json()) as { keys: (JsonWebKey & { kid: string })[] }).keys.find((k) => k.kid === head.kid)
  const rsa = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }
  if (!jwk || !await crypto.subtle.verify(rsa, await crypto.subtle.importKey('jwk', jwk, rsa, false, ['verify']), sig, text.encode(`${h}.${p}`))) throw new No(401, 'sign in')
  if (c.email_verified !== true || c.email?.toLowerCase() !== owner) throw new No(403, 'not yours')
  return c.sub
}

const lock = async (s: Setup) => crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', text.encode(s.key)), 'AES-GCM', false, ['encrypt', 'decrypt'])
/** Tied to the user id, so it opens for nobody else. */
async function seal(s: Setup, uid: string, token: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const shut = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: text.encode(uid) }, await lock(s), text.encode(token)))
  return b64(new Uint8Array([...iv, ...shut]))
}
async function unseal(s: Setup, uid: string, sealed: unknown) {
  try {
    const b = bytes(String(sealed))
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12), additionalData: text.encode(uid) }, await lock(s), b.slice(12)))
  } catch { throw new No(400, 'wrong key') } // CARDS_KEY was changed since.
}

async function plaid<T>(s: Setup, path: string, body: object): Promise<T> {
  const r = await fetch(s.host + path, {
    method: 'POST', signal: AbortSignal.timeout(25e3), body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', 'PLAID-CLIENT-ID': s.id, 'PLAID-SECRET': s.secret },
  })
  const a = await r.json() as T & { error_code?: string }
  if (!r.ok) throw new No(a.error_code === 'ITEM_LOGIN_REQUIRED' ? 409 : a.error_code === 'PRODUCT_NOT_READY' ? 425 : 502, a.error_code ?? `${r.status}`)
  return a
}

interface PlaidAccount { account_id: string; name: string; official_name?: string | null; type: string; subtype?: string | null; balances: { current: number | null; available: number | null; limit: number | null } }
interface PlaidTx { transaction_id: string; account_id: string; amount: number; date: string; authorized_date?: string | null; name: string; merchant_name?: string | null; pending: boolean; personal_finance_category?: { primary?: string } | null }
interface Due { account_id: string; next_payment_due_date: string | null; minimum_payment_amount: number | null; last_statement_balance: number | null; is_overdue: boolean | null }

/** A year of purchases and today's balances. Card numbers are not passed on, not even the last four digits. */
async function read(s: Setup, access_token: string) {
  const day = (ago: number) => new Date(Date.now() - ago * 864e5).toISOString().slice(0, 10)
  const page = (offset: number) => plaid<{ accounts: PlaidAccount[]; transactions: PlaidTx[]; total_transactions: number }>(s, '/transactions/get', { access_token, start_date: day(365), end_date: day(-1), options: { count: 500, offset } })
  const due = plaid<{ liabilities: { credit: Due[] | null } }>(s, '/liabilities/get', { access_token }).then((r) => r.liabilities.credit ?? [], () => []) // Not every bank gives these.
  const first = await page(0), all = [...first.transactions]
  while (all.length < first.total_transactions && all.length < 10_000) {
    const more = (await page(all.length)).transactions
    if (!more.length) break
    all.push(...more)
  }
  const dues = new Map((await due).map((d) => [d.account_id, d])), cards = first.accounts.filter((a) => a.type === 'credit' || a.subtype === 'checking'), ids = new Set(cards.map((a) => a.account_id))
  return {
    cards: cards.map((a) => {
      if (a.type !== 'credit') return { id: a.account_id, name: a.official_name || a.name, cash: a.balances.available ?? a.balances.current ?? 0, owed: 0, limit: null, free: null, due: null, least: null, bill: null, late: false }
      const d = dues.get(a.account_id)
      return { id: a.account_id, name: a.official_name || a.name, owed: a.balances.current ?? 0, limit: a.balances.limit, free: a.balances.available, due: d?.next_payment_due_date ?? null, least: d?.minimum_payment_amount ?? null, bill: d?.last_statement_balance ?? null, late: d?.is_overdue ?? false }
    }),
    tx: all.filter((t) => ids.has(t.account_id)).map((t) => ({ id: t.transaction_id, card: t.account_id, name: t.merchant_name || t.name, on: t.authorized_date || t.date, amount: t.amount, cat: t.personal_finance_category?.primary ?? '', ...(t.pending && { wait: true }) })),
  }
}

export async function POST(req: Request) {
  try {
    const s = setup(), uid = await who(req, s), q = await req.json() as { do?: string; sealed?: unknown; public_token?: unknown }
    if (q.do === 'hi') return say({ ok: true })
    if (q.do === 'link') {
      const ask = { client_name: 'Sunup', language: 'en', country_codes: ['US'], user: { client_user_id: uid } }
      const { link_token } = await plaid<{ link_token: string }>(s, '/link/token/create', q.sealed
        ? { ...ask, access_token: await unseal(s, uid, q.sealed) } // Signing in to the same bank again.
        : { ...ask, products: ['transactions'], optional_products: ['liabilities'], transactions: { days_requested: 365 }, account_filters: { credit: { account_subtypes: ['credit card'] }, depository: { account_subtypes: ['checking'] } } })
      return say({ token: link_token })
    }
    if (q.do === 'add') {
      const a = await plaid<{ access_token: string; item_id: string }>(s, '/item/public_token/exchange', { public_token: String(q.public_token) })
      return say({ id: a.item_id, sealed: await seal(s, uid, a.access_token) })
    }
    if (q.do === 'read') return say(await read(s, await unseal(s, uid, q.sealed)))
    if (q.do === 'remove') { await plaid(s, '/item/remove', { access_token: await unseal(s, uid, q.sealed) }); return say({ ok: true }) }
    return say({ error: 'what' }, 400)
  } catch (e) {
    if (e instanceof No) { if (e.status === 502) console.error('Plaid:', e.code); return say({ error: e.code }, e.status) }
    console.error('Cards failed:', (e as Error).name) // Never the message: it could quote what was sent.
    return say({ error: 'failed' }, 502)
  }
}
