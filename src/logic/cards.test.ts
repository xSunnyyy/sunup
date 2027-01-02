import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { POST } from '../../api/cards'

const rsa = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }
const b64 = (s: string | ArrayBuffer) => btoa(typeof s === 'string' ? s : String.fromCharCode(...new Uint8Array(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')
let pair: CryptoKeyPair, other: CryptoKeyPair, jwk: JsonWebKey
beforeAll(async () => {
  [pair, other] = await Promise.all([crypto.subtle.generateKey(rsa, true, ['sign', 'verify']), crypto.subtle.generateKey(rsa, true, ['sign', 'verify'])])
  jwk = await crypto.subtle.exportKey('jwk', pair.publicKey)
})
async function pass(more: object = {}, by = pair, head: object = { alg: 'RS256', kid: 'k' }) {
  const now = Math.floor(Date.now() / 1000)
  const t = b64(JSON.stringify(head)) + '.' + b64(JSON.stringify({ aud: 'demo', iss: 'https://securetoken.google.com/demo', sub: 'u1', iat: now, exp: now + 3600, email: 'Alex@example.com', email_verified: true, ...more }))
  return `${t}.${b64(await crypto.subtle.sign(rsa.name, by.privateKey, new TextEncoder().encode(t)))}`
}
let sent: { url: string; body: Record<string, unknown> }[] = [], answers: Record<string, (b: Record<string, unknown>) => Response>
async function ask(body: object, token?: string) {
  const r = await POST(new Request('https://board.test/api/cards', { method: 'POST', body: JSON.stringify(body), headers: { Authorization: 'Bearer ' + (token ?? await pass()) } }))
  return { status: r.status, text: await r.clone().text(), ...(await r.json()) as Record<string, never> }
}
beforeEach(() => {
  for (const [k, v] of Object.entries({ VITE_FIREBASE: 'apiKey: "k", projectId: "demo",', PLAID_CLIENT_ID: 'id', PLAID_SECRET: 'hush', PLAID_ENV: 'sandbox', CARDS_OWNER: 'alex@example.com', CARDS_KEY: 'a long made up sentence for tests' })) vi.stubEnv(k, v)
  sent = []
  answers = { '/item/public_token/exchange': () => Response.json({ access_token: 'access-secret', item_id: 'bank1' }) }
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url.includes('googleapis')) return Response.json({ keys: [{ ...jwk, kid: 'k' }] })
    const body = JSON.parse(String(init!.body)) as Record<string, unknown>
    sent.push({ url, body })
    return answers[new URL(url).pathname]!(body)
  }))
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks() })

describe('who may ask', () => {
  it('answers the owner', async () => { expect(await ask({ do: 'hi' })).toMatchObject({ status: 200, ok: true }) })
  it('refuses everyone else before anything reaches Plaid', async () => {
    const past = Math.floor(Date.now() / 1000) - 10
    for (const [token, status] of [
      ['', 401], ['a.b.c', 401], [await pass({}, other), 401], [await pass({ exp: past }), 401], [await pass({ aud: 'else' }), 401], [await pass({ iss: 'https://securetoken.google.com/else' }), 401],
      [await pass({}, pair, { alg: 'none', kid: 'k' }), 401], [await pass({}, pair, { alg: 'HS256', kid: 'k' }), 401], [await pass({}, pair, { alg: 'RS256', kid: 'unknown' }), 401],
      [await pass({ email: 'sam@example.com' }), 403], [await pass({ email_verified: false }), 403], [await pass({ email: undefined }), 403],
    ] as const) expect((await ask({ do: 'link' }, token)).status).toBe(status)
    const [h, , s] = (await pass()).split('.'), [, p] = (await pass({ sub: 'u2' })).split('.')
    expect((await ask({ do: 'link' }, `${h}.${p}.${s}`)).status).toBe(401)
    expect(sent).toEqual([])
  })
  it('does nothing until every setting is there', async () => {
    for (const k of ['PLAID_CLIENT_ID', 'PLAID_SECRET', 'CARDS_OWNER', 'CARDS_KEY', 'VITE_FIREBASE']) { vi.stubEnv(k, k === 'CARDS_KEY' ? 'short' : ''); expect((await ask({ do: 'hi' })).status).toBe(404); vi.stubEnv(k, k === 'VITE_FIREBASE' ? 'projectId: "demo"' : k === 'CARDS_OWNER' ? 'alex@example.com' : 'a long made up sentence for tests') }
    expect((await ask({ do: 'hi' })).status).toBe(200)
  })
})

describe('a bank', () => {
  const add = async () => (await ask({ do: 'add', public_token: 'p' })) as unknown as { id: string; sealed: string; text: string }
  it('is kept as something only this server and this person can open', async () => {
    const a = await add()
    expect(a.id).toBe('bank1')
    expect(a.text).not.toMatch(/access-secret|hush/)
    answers['/item/remove'] = () => Response.json({})
    expect((await ask({ do: 'remove', sealed: a.sealed })).status).toBe(200)
    expect(sent.at(-1)).toEqual({ url: 'https://sandbox.plaid.com/item/remove', body: { access_token: 'access-secret' } })
    expect(await ask({ do: 'remove', sealed: a.sealed }, await pass({ sub: 'u2' }))).toMatchObject({ status: 400, error: 'wrong key' })
    vi.stubEnv('CARDS_KEY', 'another long made up sentence')
    expect((await ask({ do: 'read', sealed: a.sealed })).status).toBe(400)
  })
  it('asks for cards and checking only, and for the same bank when signing in again', async () => {
    const { sealed } = await add()
    answers['/link/token/create'] = () => Response.json({ link_token: 'L' })
    expect(await ask({ do: 'link' })).toMatchObject({ token: 'L' })
    expect(sent.at(-1)!.body).toMatchObject({ products: ['transactions'], optional_products: ['liabilities'], account_filters: { credit: { account_subtypes: ['credit card'] }, depository: { account_subtypes: ['checking'] } } })
    await ask({ do: 'link', sealed })
    expect(sent.at(-1)!.body).toMatchObject({ access_token: 'access-secret' })
    expect(sent.at(-1)!.body).not.toHaveProperty('products')
  })
  it('reads every page, and passes on no card number', async () => {
    const { sealed } = await add()
    const all = Array.from({ length: 502 }, (_, i) => ({ transaction_id: 't' + i, account_id: i === 500 ? 'chk' : i === 501 ? 'sav' : 'c', amount: 5, date: '2027-01-02', authorized_date: i ? null : '2027-01-01', name: 'SHOP 99', merchant_name: 'Shop', pending: !i, personal_finance_category: { primary: 'TRAVEL' } }))
    const accounts = [{ account_id: 'c', name: 'Card', official_name: null, mask: '9876', type: 'credit', balances: { current: 12.5, available: 87.5, limit: 100 } }, { account_id: 'chk', name: 'Checking', type: 'depository', subtype: 'checking', balances: { current: 9, available: 7, limit: null } }, { account_id: 'sav', name: 'Savings', type: 'depository', subtype: 'savings', balances: { current: 1, available: 1, limit: null } }]
    answers['/transactions/get'] = (b) => { const o = (b.options as { offset: number }).offset; return Response.json({ accounts, transactions: all.slice(o, o + 500), total_transactions: 502 }) }
    answers['/liabilities/get'] = () => Response.json({ error_code: 'PRODUCTS_NOT_SUPPORTED' }, { status: 400 })
    const r = await ask({ do: 'read', sealed }) as unknown as { text: string; cards: object[]; tx: object[] }
    expect(r.cards).toEqual([{ id: 'c', name: 'Card', owed: 12.5, limit: 100, free: 87.5, due: null, least: null, bill: null, late: false }, { id: 'chk', name: 'Checking', cash: 7, owed: 0, limit: null, free: null, due: null, least: null, bill: null, late: false }])
    expect(r.tx).toHaveLength(501)
    expect(r.tx[0]).toEqual({ id: 't0', card: 'c', name: 'Shop', on: '2027-01-01', amount: 5, cat: 'TRAVEL', wait: true })
    expect(r.text).not.toMatch(/9876|access-secret/)
    answers['/liabilities/get'] = () => Response.json({ liabilities: { credit: [{ account_id: 'c', next_payment_due_date: '2027-01-20', minimum_payment_amount: 25, last_statement_balance: 90, is_overdue: false }] } })
    expect((await ask({ do: 'read', sealed }) as unknown as { cards: object[] }).cards[0]).toMatchObject({ due: '2027-01-20', least: 25, bill: 90 })
  })
  it('says what went wrong', async () => {
    const { sealed } = await add()
    answers['/liabilities/get'] = () => Response.json({}, { status: 400 })
    for (const [code, status] of [['ITEM_LOGIN_REQUIRED', 409], ['PRODUCT_NOT_READY', 425], ['INTERNAL_SERVER_ERROR', 502]] as const) {
      answers['/transactions/get'] = () => Response.json({ error_code: code }, { status: 400 })
      expect(await ask({ do: 'read', sealed })).toMatchObject({ status, error: code })
    }
  })
})
