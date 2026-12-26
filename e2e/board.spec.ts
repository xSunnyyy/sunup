import { expect, test, type Page } from '@playwright/test'

// The browser is set to Tokyo and the board to New York: it must show the New York day.
const start = async (page: Page, empty = false, at = '2026-12-25T15:20:00Z') => {
  await page.clock.install({ time: new Date(at) })
  await page.addInitScript(() => { localStorage['mb-prefs'] ??= '{"zone":"America/New_York"}' })
  if (empty) await page.addInitScript(() => { if (!localStorage['mb-items']) localStorage['mb-items'] = '{}' })
  await page.goto('/')
  await page.locator('#box').waitFor() // The page has loaded a moment before React draws the board.
}
// Node's, which has no types here.
declare const Buffer: { from(s: string): never }
const box = (p: Page) => p.getByRole('textbox', { name: 'Brain dump' })
const errors: string[] = []
test.beforeEach(({ page }) => { errors.length = 0; page.on('pageerror', (e) => errors.push(e.message)) })
test.afterEach(() => expect(errors).toEqual([]))

test('opens on the New York day with examples that clear and come back', async ({ page }) => {
  await start(page)
  await expect(page.locator('#date')).toHaveText(/^Fri(day)?, December 25$/)
  await expect(page.locator('#say')).toHaveText('You’re free until 1 pm, then Call. Water is overdue.')
  await page.getByRole('button', { name: 'Clear them' }).click()
  await expect(page.locator('#say')).toHaveText('Type whatever is on your mind. It will find its place.')
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.locator('#say')).toContainText('Water is overdue')
})

test('files a line, undoes it, and keeps it after a reload', async ({ page }) => {
  await start(page, true)
  await page.keyboard.press('/')
  await page.keyboard.type('call the garage')
  await expect(page.locator('#seen')).toContainText('To do today')
  await page.keyboard.press('Enter')
  const row = page.locator('#todo .nm', { hasText: 'Call the garage' })
  await expect(row).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(row).toHaveCount(0)
  await box(page).fill('rent $1500 on the 1st of every month\npayday every other friday\n<b>not bold</b>')
  await page.getByRole('button', { name: 'Sort 3' }).click()
  await page.reload()
  await expect(page.locator('#notes')).toContainText('<b>not bold</b>')
  await expect(page.locator('#money h2')).toHaveText('Until payday')
})

test('keeps a draft over a reload, and when the browser refuses to save', async ({ page }) => {
  await start(page, true)
  await box(page).fill('half a thou')
  await page.reload()
  await expect(box(page)).toHaveValue('half a thou')
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('full') } })
  await box(page).press('Enter')
  await expect(page.locator('#toast')).toContainText('Not saved')
  await expect(box(page)).toHaveValue('half a thou')
})

test('puts Escape one Undo away', async ({ page }) => {
  await start(page, true)
  await box(page).fill('something long')
  await box(page).press('Escape')
  await expect(box(page)).toHaveValue('')
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(box(page)).toHaveValue('something long')
})

test('changes the kind with one tap', async ({ page }) => {
  await start(page, true)
  await box(page).fill('call the garage')
  await page.locator('.kinds').getByRole('button', { name: 'Note' }).click()
  await expect(page.locator('#seen')).toContainText('Goes to notes')
  await box(page).press('Enter')
  await expect(page.locator('#notes')).toContainText('Call the garage')
})

test('plans a to-do into a free gap and by Find time', async ({ page }) => {
  await start(page)
  await page.getByRole('button', { name: /^Free until 1 pm/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Charge the camera' }).click()
  await expect(page.locator('#line').getByRole('button', { name: 'Charge the camera, 10:30 to 11 am' })).toBeVisible()
  await page.getByRole('button', { name: 'Find time for Swap the printer filament' }).click()
  await expect(page.locator('#toast')).toContainText('Swap the printer filament: today at 11 am')
})

test('edits, pays and deletes, each with undo', async ({ page }) => {
  await start(page)
  const money = page.locator('#money')
  await money.getByRole('checkbox', { name: 'Water paid' }).check()
  await expect(page.locator('.tot').first()).toContainText('$210')
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.locator('.tot').first()).toContainText('$264.20')
  await money.getByRole('button', { name: /^Car insurance/ }).first().click()
  await page.getByLabel('Amount').fill('$1,142.50')
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('button', { name: /^Just this one/ }).click()
  await expect(money).toContainText('$1,142.50')
  await page.locator('summary', { hasText: 'After payday' }).click()
  await expect(money.locator('details')).toContainText('$142')
  await money.getByRole('button', { name: /^Internet/ }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await page.getByRole('button', { name: /^This and later ones/ }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(money).not.toContainText('Internet')
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(money).toContainText('Internet')
})

test('returns a moved repeat to its own pattern and time', async ({ page }) => {
  await start(page, true)
  await box(page).fill('water the plants every friday')
  await box(page).press('Enter')
  await page.getByRole('button', { name: 'Find time for Water the plants' }).click()
  await page.locator('#todo').getByRole('checkbox', { name: 'Water the plants' }).click()
  const it = await page.evaluate(() => Object.values(JSON.parse(localStorage['mb-items']))[0])
  expect(it).toMatchObject({ date: '2027-01-01', anchor: '2026-12-25', time: null })
})

test('searches everything and opens the result', async ({ page }) => {
  await start(page)
  await page.keyboard.press('Control+k')
  await page.keyboard.type('airport')
  await page.getByRole('dialog').getByRole('button', { name: /Airport pickup/ }).click()
  await expect(page.getByRole('dialog')).toContainText('Terminal B')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
})

test('hides a calendar and remembers it', async ({ page }) => {
  await start(page)
  await page.getByRole('button', { name: 'Calendars' }).click()
  await page.getByRole('checkbox', { name: 'Family' }).uncheck()
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await page.reload()
  await expect(page.locator('#also')).not.toContainText('Anna birthday')
  await expect(page.locator('#line')).toContainText('Airport pickup')
})

test('moves to the next day by itself at midnight in New York', async ({ page }) => {
  await start(page, true, '2026-12-26T04:58:30Z')
  await expect(page.locator('#date')).toHaveText(/^Fri(day)?, December 25$/)
  await page.clock.runFor(120_000)
  await expect(page.locator('#date')).toHaveText(/^Sat(urday)?, December 26$/)
})

test('keeps two tabs in step', async ({ page, context }) => {
  await start(page, true)
  const other = await context.newPage()
  await start(other, true)
  await box(page).fill('call the garage')
  await box(page).press('Enter')
  await expect(other.locator('#todo')).toContainText('Call the garage')
})

test('fits the width and gives every control a 44 px target', async ({ page }) => {
  await start(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  const small = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('button')]
    .filter((b) => b.offsetHeight && b.offsetHeight < 44).map((b) => b.textContent))
  expect(small).toEqual([])
})

test('keeps tabular numerals in the built page', async ({ page }) => {
  await start(page)
  expect(await page.evaluate(() => getComputedStyle(document.body).fontVariantNumeric)).toBe('tabular-nums')
})

const URL_ = 'https://script.google.com/macros/s/AKfyc_test-1/exec'
async function connect(page: Page, reply: (key: string) => unknown) {
  await page.route(URL_, (r) => r.fulfill({ json: reply(JSON.parse(r.request().postData()!).key), headers: { 'access-control-allow-origin': '*' } }))
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByLabel('Script address').fill(URL_)
  await page.getByLabel('Key').fill('k1')
  await page.getByRole('button', { name: 'Connect' }).click()
}
test('reads Google Calendar through the script, then says when it is out of date', async ({ page }) => {
  await start(page, true)
  let up = true
  await connect(page, (key) => (up && key === 'k1' ? { cals: [
    { id: 'me', name: 'Me', events: [{ id: '1', summary: 'Dentist <i>', start: { dateTime: '2026-12-25T18:00:00Z' }, end: { dateTime: '2026-12-25T19:00:00Z' }, htmlLink: 'javascript:alert(1)', join: 'https://meet.google.com/x' }] },
    { id: 'old', name: 'Old', bad: true },
  ] } : { error: 'failed' }))
  await expect(page.getByRole('dialog')).toContainText('Connected, 2 calendars. Updated 10:20 am.')
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.locator('#stat')).toContainText('One calendar couldn’t be read')
  await page.locator('#line').getByRole('button', { name: 'Dentist <i>, 1 to 2 pm' }).click()
  await expect(page.getByRole('link', { name: 'Join the call' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Open in Google' })).toHaveCount(0)
  await page.keyboard.press('Escape')
  up = false
  await page.clock.runFor(50 * 60_000)
  await expect(page.locator('#stat')).toContainText('Calendar last updated 10:20 am. Retry')
  await expect(page.locator('#line')).toContainText('Dentist <i>')
})
test('says when the key is wrong', async ({ page }) => {
  await start(page, true)
  await connect(page, () => ({ error: 'key' }))
  await expect(page.getByRole('dialog')).toContainText('The script refused that key.')
})
test('sets a town and keeps its forecast when the examples go', async ({ page }) => {
  await start(page)
  const day = '2026-12-25', p = Array(24).fill(0)
  p[15] = 80
  await page.route('https://geocoding-api.open-meteo.com/**', (r) => r.fulfill({ json: { results: [{ name: 'Springfield', admin1: 'Vermont', country_code: 'US', latitude: 43, longitude: -72 }] } }))
  await page.route('https://api.open-meteo.com/**', (r) => r.fulfill({ json: {
    daily: { time: [day], temperature_2m_max: [51], temperature_2m_min: [40], precipitation_probability_max: [80], precipitation_sum: [0.1], snowfall_sum: [0], wind_gusts_10m_max: [10], weather_code: [61] },
    hourly: { time: p.map((_, i) => `${day}T${String(i).padStart(2, '0')}:00`), precipitation_probability: p, weather_code: Array(24).fill(61) },
  } }))
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByLabel('Town or ZIP code').fill('springfield')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Springfield, Vermont, US' }).click()
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.locator('#wx')).toHaveText('51° / 40°, rain likely')
  await expect(page.locator('#sky')).toContainText('Rain likely at 3 pm, during Airport pickup')
  await page.getByRole('button', { name: 'Clear them' }).click()
  await expect(page.locator('#wx')).toHaveText('51° / 40°, rain likely')
})
test('hides amounts everywhere, and remembers', async ({ page }) => {
  await start(page)
  await page.getByRole('button', { name: 'Hide amounts' }).click()
  await page.reload()
  expect(await page.locator('#root').innerText()).not.toMatch(/\$\d/)
  await page.getByRole('button', { name: 'Show amounts' }).click()
  await expect(page.locator('#money')).toContainText('$264.20')
})
test('shows the name of every overlapping event', async ({ page }) => {
  await start(page, true)
  await box(page).fill('standup at 3:15pm for 15 min\nairport pickup 3-4pm\nschool run 3:30-4:30pm\none on one 3:30-4pm\nreview 3-3:30pm')
  await box(page).press('Enter')
  const names = page.locator('#line .ev .n')
  await expect(names).toHaveCount(5)
  // Whole names, inside their own shape.
  expect(await names.evaluateAll((all) => all.filter((n) => {
    const a = n.getBoundingClientRect(), b = n.closest('button')!.getBoundingClientRect()
    return !a.height || n.scrollHeight > n.clientHeight + 1 || n.scrollWidth > n.clientWidth + 1 || a.left < b.left || a.right > b.right + 1 || a.top < b.top - 1 || a.bottom > b.bottom + 1
  }).map((n) => n.textContent))).toEqual([])
})

test('saves a backup and restores it on another device', async ({ page, browser }) => {
  await start(page)
  await page.evaluate(() => { navigator.canShare = () => false })
  await box(page).fill('rent $1500 on the 1st of every month\npayday $2400 jan 8 every 2 weeks\na private idea')
  await box(page).press('Enter')
  await page.getByRole('button', { name: 'Settings' }).click()
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save a backup' }).click()])
  expect(file.suggestedFilename()).toBe('morning-board-2026-12-25.json')
  await expect(page.getByRole('dialog')).toContainText('Last backup December 25.')

  const other = await (await browser.newContext()).newPage()
  await start(other)
  await other.getByRole('button', { name: 'Settings' }).click()
  await other.getByLabel('Backup file').setInputFiles('package.json')
  await expect(other.getByRole('alert')).toHaveText('That file isn’t a backup of this board.')
  await other.getByLabel('Backup file').setInputFiles(await file.path())
  await expect(other.locator('#toast')).toContainText('Restored 3 things')
  await expect(other.locator('#notes')).toContainText('A private idea')
  await expect(other.locator('#money')).toContainText('$1,500')
  await expect(other.locator('#todo')).not.toContainText('Charge the camera')
  await other.getByRole('button', { name: 'Undo' }).click()
  await expect(other.locator('#todo')).toContainText('Charge the camera')
  await expect(other.locator('#notes')).not.toContainText('A private idea')
})
test('opens and files things with no connection', async ({ page, context }) => {
  await start(page, true)
  await page.evaluate(async () => { await navigator.serviceWorker.ready; if (!navigator.serviceWorker.controller) await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r)) })
  await context.setOffline(true)
  await page.reload()
  await box(page).fill('call the garage')
  await box(page).press('Enter')
  await page.reload()
  await expect(page.locator('#todo')).toContainText('Call the garage')
  expect(await page.evaluate(() => document.fonts.ready.then(() => [...document.fonts].some((f) => f.status === 'loaded')))).toBe(true)
})
test('can be installed', async ({ page, request }) => {
  await start(page)
  const m = await (await request.get('/manifest.webmanifest')).json() as { display: string; icons: { src: string }[] }
  expect(m.display).toBe('standalone')
  for (const i of m.icons) expect((await request.get('/' + i.src)).headers()['content-type']).toBe('image/png')
})
test('shows the homelab only when something is wrong', async ({ page }) => {
  let reply: object = { down: [] }
  await page.route('**/api/homelab', (r) => r.fulfill({ json: reply }))
  await start(page, true)
  const line = page.locator('#also .beet')
  // One minute at a time: a bigger jump would also run out a request's timeout.
  const minutes = async (n: number) => { while (n--) { await page.clock.runFor(60_000); await page.waitForTimeout(50) } }
  await expect(line).toHaveCount(0)
  reply = { down: ['Music'] }
  await minutes(6)
  await expect(line).toHaveText('Homelab down: Music')
  reply = { lost: true }
  await minutes(8)
  await expect(line).toHaveText(/^Homelab unreachable since 10:\d\d am$/)
  reply = { down: [] }
  await minutes(3)
  await expect(line).toHaveCount(0)
})
test('a packed day stays readable', async ({ page }) => {
  await page.addInitScript(() => {
    const ev = Array.from({ length: 40 }, (_, i) => ({ id: 'g:c|' + i, cal: 'c', name: ['Sync', 'Review of the plan', 'One on one', 'Dentist appointment'][i % 4] + ' ' + i, date: '2026-12-25', time: 7 + (i * 0.37) % 14, dur: [0.25, 0.5, 1, 1.5][i % 4] }))
    localStorage['mb-items'] = '{}'
    localStorage['mb-gcal'] = JSON.stringify({ at: 2, cals: [{ id: 'c', name: 'C' }], ev })
  })
  await start(page, true)
  const button = page.locator('#line .ev button').last()
  const said = (await button.getAttribute('aria-label'))!.replace(',', '')
  expect(said).toBe(`${await button.locator('.n').textContent()} ${await button.locator('.t').textContent()}`)
  if (page.viewportSize()!.width > 800) expect((await page.locator('#day').boundingBox())!.height).toBeLessThan(400)
})
test('free time never runs under the next event', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.addInitScript(() => {
    localStorage['mb-items'] = '{}'
    localStorage['mb-gcal'] = JSON.stringify({ at: 2, cals: [{ id: 'c', name: 'C' }], ev: [{ id: 'g:c|1', cal: 'c', name: 'Lunch', date: '2026-12-25', time: 13 + 2 / 3, dur: 1 }] })
  })
  await start(page, true, '2026-12-25T16:46:00Z')
  await expect(page.getByRole('button', { name: 'Free after 2:40 pm' })).toHaveText('Free after 2:40 pm')
  const gap = page.getByRole('button', { name: 'Free until 1:40 pm' })
  await expect(gap).toHaveText('Free')
  const [a, b] = [await gap.boundingBox(), await page.locator('#line .ev').boundingBox()]
  expect(a!.x + a!.width).toBeLessThan(b!.x - 8)
})
test('an event can repeat on the days you pick', async ({ page }) => {
  await start(page, true)
  await box(page).fill('swim today at 8:45am')
  await box(page).press('Enter')
  await page.locator('#toast').waitFor()
  const open = () => page.locator('[data-ed]', { hasText: 'Swim' }).first().click()
  await page.evaluate(() => { const i = JSON.parse(localStorage['mb-items']); (Object.values(i)[0] as { time: number }).time = 15; localStorage['mb-items'] = JSON.stringify(i) })
  await page.reload()
  await open()
  const form = page.getByRole('dialog')
  await form.getByLabel('Repeats').selectOption('Certain days')
  await expect(form.getByRole('checkbox', { name: 'Fri' })).toBeChecked()
  await form.getByRole('checkbox', { name: 'Fri' }).uncheck()
  await form.getByRole('button', { name: 'Save' }).click()
  await expect(form.getByRole('alert')).toHaveText('Pick at least one day.')
  for (const d of ['Mon', 'Tue', 'Wed', 'Thu']) await form.getByRole('checkbox', { name: d }).check()
  await form.getByRole('button', { name: 'Save' }).click()
  // It was a Friday, so it starts on Monday, and the board goes there.
  await expect(page.locator('#day h2')).toHaveText('Monday, December 28')
  await expect(page.locator('#line .ev')).toHaveCount(1)
  for (const n of [1, 1, 1, 0, 0, 0, 1]) {
    await page.getByRole('button', { name: 'Next day' }).click()
    await expect(page.locator('#line .ev')).toHaveCount(n)
  }
  await open()
  await expect(form.getByRole('checkbox', { name: 'Thu' })).toBeChecked()
  await expect(form.getByRole('checkbox', { name: 'Fri' })).not.toBeChecked()
})
test('typing the days makes one repeating event', async ({ page }) => {
  await start(page, true)
  await box(page).fill('daily swim class at 845 monday through thursday')
  await expect(page.locator('#seen')).toContainText('at 8:45 am, every Mon to Thu')
  await box(page).press('Enter')
  expect(await page.evaluate(() => Object.keys(JSON.parse(localStorage['mb-items'])).length)).toBe(1)
})
test('names on the line share one type and are never cut off', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage['mb-items'] = '{}'
    const ev = ([['Summit', 13 + 2 / 3, 1], ['Long dinner', 18, 3], ['Standup', 11, 0.25], ['Planning review', 15, 1]] as const).map(([name, time, dur], i) => ({ id: 'g:c|' + i, cal: 'c', name, date: '2026-12-25', time, dur }))
    localStorage['mb-gcal'] = JSON.stringify({ at: 2, cals: [{ id: 'c', name: 'C' }], ev })
  })
  await start(page, true)
  for (const width of [1100, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 })
    const names = page.locator('#line .ev .n')
    await expect(names).toHaveCount(4)
    await expect.poll(() => names.evaluateAll((all) => all.filter((n) => n.scrollWidth > n.clientWidth + 1).map((n) => n.textContent))).toEqual([])
    expect(await names.evaluateAll((all) => new Set(all.map((n) => { const s = getComputedStyle(n); return [s.fontStretch, s.fontSize, s.fontWeight].join() })).size)).toBe(1)
  }
})
test('one day of a repeating event can be skipped or changed', async ({ page }) => {
  await start(page, true)
  await box(page).fill('swim every mon-thu 8:45am')
  await box(page).press('Enter')
  const next = page.getByRole('button', { name: 'Next day' }), ev = page.locator('#line .ev button'), form = page.getByRole('dialog')
  const go = async (heading: string) => { while ((await page.locator('#day h2').textContent()) !== heading) await next.click() }
  await expect(page.locator('#day h2')).toHaveText('Monday, December 28')
  await go('Wednesday, December 30')
  await ev.click()
  await expect(form.getByLabel('Date')).toHaveValue('2026-12-30')
  await form.getByRole('button', { name: 'Save' }).click() // Nothing changed, so nothing is asked.
  await expect(form).toHaveCount(0)
  await ev.click()
  await form.getByRole('button', { name: 'Delete' }).click()
  await form.getByRole('button', { name: 'Just this one' }).click()
  await expect(ev).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(ev).toHaveCount(1)
  await ev.click()
  await form.getByRole('button', { name: 'Delete' }).click()
  await form.getByRole('button', { name: 'Just this one' }).click()
  await go('Thursday, December 31')
  await ev.click()
  await form.getByLabel('Starts, if any').fill('11:00')
  await form.getByRole('button', { name: 'Save' }).click()
  await expect(form).toContainText('Thursday')
  await form.getByRole('button', { name: 'Just this one' }).click()
  await expect(ev).toHaveAttribute('aria-label', 'Swim, 11 to 12 pm')
  await go('Monday, January 4')
  await expect(ev).toHaveAttribute('aria-label', /^Swim, 8:45 /)
  await ev.click()
  await form.getByRole('button', { name: 'Delete' }).click()
  await form.getByRole('button', { name: 'This and later ones' }).click()
  await go('Tuesday, January 5')
  await expect(ev).toHaveCount(0)
})
test('the line to payday names what is due and only marks what is paid', async ({ page }) => {
  await page.addInitScript(() => {
    const bill = (name: string, date: string, paid = false) => ({ kind: 'bill', name, amount: 10, date, repeat: 'monthly', dom: +date.slice(8), paid: paid ? { [date]: '2026-12-25' } : {} })
    localStorage['mb-items'] ??= JSON.stringify({ p: { kind: 'payday', name: 'Payday', date: '2027-01-08', repeat: 'biweekly' }, a: bill('Water', '2026-12-26', true), b: bill('Card', '2026-12-27'), c: bill('Phone', '2027-01-01'), d: bill('Rent', '2027-01-01'), e: bill('Loan', '2027-01-04') })
  })
  await start(page)
  const names = page.locator('#pay .bl span')
  await expect(names).toHaveText(['Loan', 'Phone and Rent', 'Card'])
  await expect(page.locator('#pay .bl.p')).toHaveCount(1)
  const over = await page.evaluate(() => {
    const r = [...document.querySelectorAll('#pay .bl span')].map((e) => e.getBoundingClientRect()), box = document.querySelector('.pd')!.getBoundingClientRect()
    return [...r, box].some((a, i, all) => all.slice(i + 1).some((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom))
  })
  expect(over).toBe(false)
  await page.getByRole('checkbox', { name: 'Loan paid' }).check()
  await expect(names).toHaveText(['Phone and Rent', 'Card'])
})
test('one line can hold an event, a to-do and a note', async ({ page }) => {
  await start(page, true)
  await box(page).fill('dinner at 8pm, bar 42 at 1am, need to get groceries, it feels like spring')
  await expect(page.locator('#seen li')).toHaveText([/Calendar.*Dinner, today at 8 pm/, /Calendar.*Bar 42, tomorrow at 1 am/, /To do.*Get groceries, today/, /Note.*It feels like spring/])
  await expect(page.locator('#go')).toHaveText('Sort 4')
  await box(page).press('Enter')
  await expect(page.locator('#line .ev')).toHaveCount(1)
  await expect(page.locator('#todo')).toContainText('Get groceries')
  await expect(page.locator('#notes')).toContainText('It feels like spring')
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.locator('#line .ev')).toHaveCount(0)
})
test('follows the device’s time zone until another is picked', async ({ page }) => {
  await page.addInitScript(() => { localStorage['mb-prefs'] ??= '{}' })
  await start(page, true)
  await expect(page.locator('#date')).toHaveText(/^Sat(urday)?, December 26$/)
  await connect(page, () => ({ cals: [{ id: 'me', name: 'Me', events: [{ id: '1', summary: 'Dentist', start: { dateTime: '2026-12-25T18:00:00Z' }, end: { dateTime: '2026-12-25T19:00:00Z' } }] }] }))
  const zone = page.getByLabel('Show times in')
  await expect(zone.locator('option').first()).toHaveText('This device’s, Asia/Tokyo')
  await expect(page.getByRole('dialog')).toContainText('It is Saturday, 12:20 am there.')
  await zone.selectOption('America/Los_Angeles')
  await expect(page.getByRole('dialog')).toContainText('It is Friday, 7:20 am there.')
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.locator('#date')).toHaveText(/^Fri(day)?, December 25$/)
  await expect(page.locator('#line').getByRole('button', { name: 'Dentist, 10 to 11 am' })).toBeVisible()
  await page.reload()
  await expect(page.locator('#date')).toHaveText(/^Fri(day)?, December 25$/)
})
test('adds an Outlook file, updates it, and takes it away', async ({ page }) => {
  await start(page)
  const meeting = (name: string, at: string) => `BEGIN:VEVENT\r\nUID:${name}\r\nSUMMARY:${name}\r\nDTSTART:20261225T${at}00Z\r\nDURATION:PT1H\r\nRRULE:FREQ=WEEKLY\r\nEND:VEVENT\r\n`
  const add = async (name: string, text: string) => {
    if (!(await page.getByRole('dialog').isVisible())) await page.getByRole('button', { name: 'Settings' }).click()
    await page.getByLabel('Calendar file').setInputFiles({ name, mimeType: 'text/calendar', buffer: Buffer.from(text) })
  }
  const ics = (...m: string[]) => `BEGIN:VCALENDAR\r\n${m.join('')}END:VCALENDAR\r\n`, line = page.locator('#line .ev')
  await add('notes.txt', 'hello')
  await expect(page.getByRole('alert')).toHaveText('That isn’t a calendar file. It should end in .ics.')
  await add('Work.ics', ics(meeting('Budget <b>', '1900')))
  await expect(page.locator('#toast')).toContainText('Added Work, 53 events')
  await expect(line).toHaveCount(1) // The example events are gone.
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(line).toHaveCount(2)
  await add('Work.ics', ics(meeting('Budget <b>', '1900')))
  await page.reload()
  await page.locator('#line').getByRole('button', { name: 'Budget <b>, 2 to 3 pm' }).click()
  await expect(page.getByRole('dialog')).toContainText('From Work')
  await page.keyboard.press('Escape')
  await add('Work (1).ics', ics(meeting('Review', '2100')))
  await expect(page.locator('#toast')).toContainText('Updated Work')
  await expect(line).toHaveCount(1)
  await expect(line).toContainText('Review')
  await page.getByRole('button', { name: 'Calendars', exact: true }).click()
  await page.getByRole('checkbox', { name: 'Work' }).uncheck()
  await expect(line).toHaveCount(0)
  await page.getByRole('checkbox', { name: 'Work' }).check()
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Remove Work' }).click()
  await expect(line).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(line).toHaveCount(1)
})
test('a busy day in the week says how many, and a quiet one says what', async ({ page }) => {
  await start(page, true)
  await box(page).fill('brunch tomorrow 9am\nplanning meeting tomorrow 10am\nlunch tomorrow 12pm\ndentist sunday 3pm')
  await box(page).press('Enter')
  const day = page.locator('#week .wk')
  await expect(day.nth(1).locator('.x')).toHaveText(page.viewportSize()!.width < 1100 ? '3 events' : '3 events from 9 am')
  await expect(day.nth(2).locator('.x')).toHaveText('Dentist')
  await day.nth(1).click()
  await expect(page.locator('#day h2')).toHaveText('Saturday, December 26')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
})
test('the line says when each thing starts', async ({ page }) => {
  test.skip(page.viewportSize()!.width < 1100, 'The phone writes the times out.')
  await start(page, true)
  await box(page).fill('demo at 11:30am for 30 min\nlunch with the whole team 12-1pm\ndinner 6:45pm')
  await box(page).press('Enter')
  const edge = (l: import('@playwright/test').Locator) => l.evaluate((e) => Math.round(e.getBoundingClientRect().left))
  for (const [i, t] of ['11:30', '12', '6:45'].entries()) expect(await edge(page.locator('#line .hr', { has: page.getByText(t, { exact: true }) }))).toBe(await edge(page.locator('#line .ev').nth(i)))
  const marks = await page.locator('#line .hr span').evaluateAll((all) => all.map((e) => e.getBoundingClientRect()).sort((a, b) => a.left - b.left).map((r) => [r.left, r.right]))
  for (let i = 1; i < marks.length; i++) expect(marks[i]![0]).toBeGreaterThan(marks[i - 1]![1]!)
})
test('shows a day’s weather under its date', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage['mb-items'] = '{}'
    const p = Array(24).fill(0).map((_, i) => (i === 9 ? 90 : 0)), day = '2026-12-26'
    localStorage['mb-feeds'] = JSON.stringify({ weather: { at: 1798212000000, zone: 'America/New_York', days: { [day]: { hi: 50, lo: 44, p: 90, gust: 54, heavy: true, type: 'rain' } }, hours: { [day]: { p, c: Array(24).fill(61) } } } })
  })
  await start(page, true)
  await expect(page.locator('#sky')).toHaveCount(0)
  await box(page).fill('demo tomorrow 9:30am for 30 min')
  await box(page).press('Enter')
  await page.locator('#week .wk').nth(1).click()
  await expect(page.locator('#sky')).toContainText('50° / 44°')
  await expect(page.locator('#sky')).toContainText('during Demo')
  const y = async (s: string) => (await page.locator(s).first().boundingBox())!, date = await y('#day h2'), sky = await y('#sky'), first = await y('#line .gap button')
  expect(sky.y).toBeGreaterThanOrEqual(date.y + date.height)
  expect(sky.y + sky.height).toBeLessThanOrEqual(first.y)
})
