import { expect, test, type Browser, type Page } from '@playwright/test'

declare const Buffer: { from(s: string): { toString(as: string): string } }
const DOCS = 'http://127.0.0.1:8180/v1/projects/demo-board/databases/(default)/documents'
const who = () => 'u' + Math.random().toString(36).slice(2)

// ---- the rules, asked directly
const b64 = (x: unknown) => Buffer.from(JSON.stringify(x)).toString('base64url')
const token = (uid: string) => `${b64({ alg: 'none' })}.${b64({ sub: uid, user_id: uid, aud: 'demo-board', iss: 'https://securetoken.google.com/demo-board', iat: 1, exp: 4e9 })}.`
const auth = (uid?: string): Record<string, string> => (uid ? { Authorization: 'Bearer ' + token(uid) } : {})
const read = async (owner: string, as?: string) => (await fetch(`${DOCS}/users/${owner}/board`, { headers: auth(as) })).status
const write = async (owner: string, as: string | undefined, t: number, more = {}, stamp = true, path = `users/${owner}/board/i_a`) => (await fetch(`${DOCS}:commit`, {
  method: 'POST', headers: auth(as),
  body: JSON.stringify({ writes: [{
    update: { name: `projects/demo-board/databases/(default)/documents/${path}`, fields: { v: { stringValue: '{}' }, t: { integerValue: `${t}` }, ...more } },
    ...(stamp && { updateTransforms: [{ fieldPath: 's', setToServerValue: 'REQUEST_TIME' }] }),
  }] }),
})).status

test('only the person signed in can open or change their board', async () => {
  const me = who(), other = who()
  expect(await write(me, me, 5)).toBe(200)
  expect(await read(me, me)).toBe(200)
  for (const as of [undefined, other]) {
    expect(await read(me, as)).toBe(403)
    expect(await write(me, as, 9)).toBe(403)
  }
  expect(await write(me, me, 9, {}, true, `other/${me}`)).toBe(403)
})
test('an older change, another shape or a made-up arrival time is refused', async () => {
  const me = who()
  expect(await write(me, me, 5)).toBe(200)
  expect(await write(me, me, 4)).toBe(403)
  expect(await write(me, me, 6, { extra: { stringValue: 'x' } })).toBe(403)
  expect(await write(me, me, 6, { v: { integerValue: '1' } })).toBe(403)
  expect(await write(me, me, 6, {}, false)).toBe(403)
  expect(await write(me, me, 6)).toBe(200)
})

// ---- the page, on two devices
async function device(browser: Browser, items: object | null = {}) {
  const c = await browser.newContext(), page = await c.newPage()
  if (items) await page.addInitScript((i) => { localStorage['mb-items'] ??= i }, JSON.stringify(items))
  await page.goto('/')
  await page.locator('#box').waitFor()
  return page
}
const settings = (p: Page) => p.getByRole('button', { name: 'Settings', exact: true }).first().click()
async function signIn(p: Page, email: string) {
  await p.evaluate((e) => { localStorage['test-user'] = e }, email)
  await settings(p)
  await p.getByRole('button', { name: 'Sign in with Google' }).click()
}
const saved = (p: Page) => expect(p.getByText('Everything is saved online.')).toBeVisible()
const shut = (p: Page) => p.keyboard.press('Escape')
async function type(p: Page, text: string) {
  await p.getByRole('textbox', { name: 'Brain dump' }).fill(text)
  await p.getByRole('textbox', { name: 'Brain dump' }).press('Enter')
}
const todo = (p: Page, text: string) => p.locator('#todo').getByText(text)

test('two boards become one, and each change shows on the other device', async ({ browser }) => {
  const email = who() + '@example.com', T = '2030-01-10'
  const a = await device(browser, { w: { kind: 'bill', name: 'Water', date: T, amount: 30 }, n: { kind: 'note', name: 'Paint is eggshell' } })
  await signIn(a, email); await saved(a); await shut(a)
  const b = await device(browser, { x: { kind: 'bill', name: 'water', date: T, amount: 30 }, m: { kind: 'note', name: 'Wifi is upstairs' } })
  await signIn(b, email); await saved(b); await shut(b)
  for (const p of [a, b]) {
    await expect(p.locator('#notes')).toContainText('Paint is eggshell')
    await expect(p.locator('#notes')).toContainText('Wifi is upstairs')
    expect(await p.evaluate(() => Object.values(JSON.parse(localStorage['mb-items']) as { kind: string }[]).filter((v) => v.kind === 'bill').length)).toBe(1)
  }
  await type(a, 'buy lamp')
  await expect(todo(b, 'buy lamp')).toBeVisible({ timeout: 5000 })
  await todo(b, 'buy lamp').click()
  await b.getByRole('button', { name: 'Delete' }).click()
  await expect(todo(a, 'buy lamp')).toBeHidden({ timeout: 5000 })
  await b.getByRole('button', { name: 'Undo' }).click()
  await expect(todo(a, 'buy lamp')).toBeVisible({ timeout: 5000 })
})

test('changes made offline arrive later, and never replace a newer one', async ({ browser }) => {
  const email = who() + '@example.com', a = await device(browser, { k: { kind: 'note', name: 'First' } })
  await signIn(a, email); await saved(a); await shut(a)
  const b = await device(browser)
  await signIn(b, email); await saved(b); await shut(b)
  const rename = async (p: Page, from: string, to: string) => {
    await p.locator('#notes').getByText(from).click()
    await p.getByRole('dialog').getByRole('textbox').first().fill(to)
    await p.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  }
  await a.context().setOffline(true)
  await type(a, 'buy rope')
  await rename(a, 'First', 'Older')
  await rename(b, 'First', 'Newer')
  await b.waitForTimeout(1000)
  await expect(todo(b, 'buy rope')).toBeHidden()
  await a.context().setOffline(false)
  await expect(todo(b, 'buy rope')).toBeVisible({ timeout: 20_000 })
  for (const p of [a, b]) await expect(p.locator('#notes')).toContainText('Newer')
})

test('it stays signed in, and signing out leaves nothing behind', async ({ browser }) => {
  const email = who() + '@example.com', a = await device(browser, null)
  await expect(a.getByText('Showing examples.')).toBeVisible()
  await signIn(a, email); await saved(a); await shut(a)
  await type(a, 'buy nails')
  await a.reload()
  await settings(a); await saved(a)
  await expect(a.getByText(`Signed in as ${email}`)).toBeVisible()
  await a.getByRole('button', { name: 'Sign out' }).click()
  await a.getByRole('button', { name: /^Sign out/ }).click()
  await expect(todo(a, 'buy nails')).toBeHidden()
  await expect(a.getByText('Showing examples.')).toBeVisible()
  expect(await a.evaluate(() => JSON.stringify(localStorage))).not.toMatch(/nails|"mb-cloud"/i)
  await signIn(a, email); await saved(a); await shut(a)
  await expect(todo(a, 'buy nails')).toBeVisible()
  await expect(a.getByText('Showing examples.')).toBeHidden()
})

test('the sign-in window opens, and closing it is not an error', async ({ browser }) => {
  const a = await device(browser)
  await settings(a)
  const button = a.getByRole('button', { name: 'Sign in with Google' })
  const [shutIt] = await Promise.all([a.waitForEvent('popup'), button.click()])
  await shutIt.close()
  await expect(button).toBeEnabled({ timeout: 15_000 })
  await expect(a.getByRole('alert')).toHaveCount(0)
  const [pop] = await Promise.all([a.waitForEvent('popup'), button.click()])
  const email = pop.locator('#email-input')
  await pop.getByText('Add new account').waitFor()
  // The emulator's window answers clicks a moment after it is drawn.
  await expect(async () => {
    if (!await email.isVisible()) await pop.getByText('Add new account').click({ timeout: 500 })
    await email.fill(who() + '@example.com', { timeout: 2000 })
  }).toPass()
  await pop.locator('#sign-in').click()
  await expect(a.getByText('Everything is saved online.')).toBeVisible({ timeout: 15_000 })
})

test('the calendar key goes to other devices only when asked, and can be taken back', async ({ browser }) => {
  const email = who() + '@example.com', url = 'https://script.google.com/macros/s/made-up/exec', keys: string[] = []
  const a = await device(browser), b = await device(browser)
  for (const p of [a, b]) {
    await p.route('https://script.google.com/**', (r) => {
      keys.push((JSON.parse(r.request().postData()!) as { key: string }).key)
      return r.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, json: { cals: [{ id: 'c', name: 'Home', events: [] }] } })
    })
    await signIn(p, email); await saved(p)
  }
  const on = (p: Page) => p.getByText('Connected, 1 calendars.'), tick = a.getByLabel('Use this calendar on all my devices')
  await a.getByLabel('Script address').fill(url)
  await a.getByLabel('Key').fill('first')
  await a.getByRole('button', { name: 'Connect', exact: true }).click()
  await expect(on(a)).toBeVisible()
  await expect(tick).not.toBeChecked()
  await b.waitForTimeout(1500)
  expect(await b.evaluate(() => localStorage['mb-conn'] as string | undefined)).toBeUndefined()
  await tick.check()
  await expect(on(b)).toBeVisible()
  await expect(on(a)).toBeVisible()
  expect(new Set(keys)).toEqual(new Set(['first']))
  await tick.uncheck()
  await expect(on(b)).toBeHidden()
  await expect(b.getByLabel('Script address')).toBeVisible()
  await expect(on(a)).toBeVisible()
  await tick.check()
  await expect(on(b)).toBeVisible()
  await b.getByRole('button', { name: 'Disconnect on all devices' }).click()
  await expect(a.getByLabel('Script address')).toBeVisible()
})

test('a device with its own key keeps it when sharing stops elsewhere', async ({ browser }) => {
  const email = who() + '@example.com', conn = (key: string) => JSON.stringify({ url: 'https://script.google.com/macros/s/made-up/exec', key })
  const a = await device(browser), b = await device(browser)
  for (const [p, key] of [[a, 'one'], [b, 'two']] as const) {
    await p.route('https://script.google.com/**', (r) => r.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, json: { cals: [] } }))
    await p.evaluate((c) => { localStorage['mb-conn'] = c }, conn(key))
    await p.reload()
  }
  await signIn(a, email); await saved(a)
  const tick = a.getByLabel('Use this calendar on all my devices')
  await tick.check(); await saved(a)
  await tick.uncheck(); await saved(a)
  await signIn(b, email); await saved(b)
  expect(await b.evaluate(() => localStorage['mb-conn'] as string)).toBe(conn('two'))
})

test('bills paid on either device stay paid when their boards are joined', async ({ browser }) => {
  const email = who() + '@example.com', rent = (paid: object) => ({ kind: 'bill', name: 'Rent', date: '2030-01-10', amount: 30, repeat: 'monthly', dom: 10, paid })
  const a = await device(browser, { a: rent({ '2030-01-10': '2030-01-09' }) }), b = await device(browser, { b: rent({ '2030-02-10': '2030-02-09' }) })
  await signIn(a, email); await saved(a)
  await signIn(b, email); await saved(b)
  const paid = (p: Page) => p.evaluate(() => Object.values(JSON.parse(localStorage['mb-items']) as Record<string, { paid: object }>).map((v) => Object.keys(v.paid).sort()))
  for (const p of [a, b]) await expect.poll(() => paid(p)).toEqual([['2030-01-10', '2030-02-10']])
})

/** Stands in for this site's own server and for Plaid's window. */
async function fakeCards(p: Page, owner: boolean, asked: string[]) {
  await p.route('**/api/cards', async (r) => {
    const q = JSON.parse(r.request().postData()!) as { do: string; sealed?: string; public_token?: string }
    expect(r.request().headers().authorization).toMatch(/^Bearer .+\..+\./)
    asked.push([q.do, q.sealed ?? q.public_token].filter(Boolean).join(' '))
    if (!owner) return r.fulfill({ status: 403, json: { error: 'not yours' } })
    return r.fulfill({ json: { hi: { ok: true }, link: { token: 'L' }, add: { id: 'bank1', sealed: 'shut' }, remove: { ok: true }, read: {
      cards: [{ id: 'c', name: 'Everyday', owed: 12.5, limit: 100, free: 87.5, due: null, least: null, bill: null, late: false }],
      tx: [{ id: 't', card: 'c', name: 'Corner Market', on: '2026-01-01', amount: 12.5, cat: 'FOOD_AND_DRINK' }],
    } }[q.do] })
  })
  await p.route('https://cdn.plaid.com/**', (r) => r.fulfill({ contentType: 'text/javascript', body: 'window.Plaid = { create: (o) => ({ open: () => setTimeout(() => o.onSuccess("pub", { institution: { name: "First Bank" } })), destroy() {} }) }' }))
}
const budget = (p: Page) => p.getByRole('link', { name: 'Budget' }).click()

test('a card connected on one device shows on the other, and leaves both', async ({ browser }) => {
  const email = who() + '@example.com', a = await device(browser), b = await device(browser), asked: string[] = []
  for (const p of [a, b]) { await fakeCards(p, true, asked); await signIn(p, email); await saved(p); await shut(p); await budget(p) }
  await a.getByRole('button', { name: 'Connect a bank' }).click()
  for (const p of [a, b]) {
    await expect(p.locator('#cards')).toContainText('$12.50')
    await p.getByRole('button', { name: 'Recent purchases (1)' }).click()
    await expect(p.locator('#recent')).toContainText('Corner Market')
  }
  expect(asked).toContain('add pub')
  expect(asked.filter((x) => x === 'read shut')).toHaveLength(2)
  // Purchases stay out of the account.
  const uid = await a.evaluate(() => (JSON.parse(localStorage['mb-cloud']) as { uid: string }).uid)
  const online = await (await fetch(`${DOCS}/users/${uid}/board`, { headers: auth(uid) })).text()
  expect(online).toContain('b_bank1')
  expect(online).not.toContain('Corner Market')
  await b.getByRole('button', { name: 'Disconnect First Bank' }).click()
  await b.getByRole('button', { name: 'Disconnect', exact: true }).click()
  for (const p of [a, b]) {
    await expect(p.getByRole('button', { name: 'Connect a bank' })).toBeVisible()
    expect(await p.evaluate(() => localStorage['mb-cards'] as string)).toBe('{}')
  }
  expect(asked).toContain('remove shut')
})

test('nobody but the owner is offered cards', async ({ browser }) => {
  const a = await device(browser), asked: string[] = []
  await fakeCards(a, false, asked)
  await signIn(a, who() + '@example.com'); await saved(a); await shut(a); await budget(a)
  await expect.poll(() => asked).toEqual(['hi'])
  await expect(a.locator('#goals')).toBeVisible()
  await expect(a.locator('#cards')).toHaveCount(0)
})

test('a device updated later still gets what its old version passed over', async ({ browser }) => {
  const email = who() + '@example.com', a = await device(browser, { g: { kind: 'goal', name: 'New desk', amount: 400, saved: 100 } }), b = await device(browser)
  await signIn(a, email); await saved(a); await shut(a)
  await signIn(b, email); await saved(b); await shut(b); await budget(b)
  await expect(b.locator('#goals')).toContainText('New desk')
  // As the version before goals would have left it: read up to now, and nothing to show for it.
  await b.addInitScript(() => {
    if (sessionStorage.was) return
    sessionStorage.was = 1
    const me = JSON.parse(localStorage['mb-cloud']) as { v?: number; seen: number }
    delete me.v
    localStorage['mb-cloud'] = JSON.stringify({ ...me, seen: me.seen + 3600e3 })
    localStorage['mb-items'] = '{}'
  })
  await b.reload()
  await expect(b.locator('#goals')).toContainText('New desk')
})
