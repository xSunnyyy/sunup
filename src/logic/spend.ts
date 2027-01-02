// What the cards say, added up. Plaid counts money spent as positive, and a refund as negative.
import { D, diff, pad, plus } from './dates'

/** A credit card, or a checking account when `cash` says what is in it. */
export interface Card { id: string; name: string; cash?: number; owed: number; limit: number | null; free: number | null; due: string | null; least: number | null; bill: number | null; late: boolean }
export interface Tx { id: string; card: string; name: string; on: string; amount: number; cat: string; wait?: boolean }
/** One bank's answer, kept on this device only. `bad` says why the last try failed. */
export interface Feed { at: number; cards: Card[]; tx: Tx[]; bad?: 'again' | 'wait' | 'key' | 'slow' }
/** A connected bank. `sealed` is its access token, which only the server can open. */
export interface Bank { name: string; sealed: string }

const NAMES: Record<string, string> = {
  FOOD_AND_DRINK: 'Food and drink', GENERAL_MERCHANDISE: 'Shopping', GENERAL_SERVICES: 'Services', GOVERNMENT_AND_NON_PROFIT: 'Government and giving', HOME_IMPROVEMENT: 'Home',
  PERSONAL_CARE: 'Personal care', RENT_AND_UTILITIES: 'Rent and utilities', TRANSPORTATION: 'Getting around', BANK_FEES: 'Fees and interest', LOAN_PAYMENTS: 'Card payment', '': 'Other', OTHER: 'Other',
}
export const catName = (c: string) => NAMES[c] ?? c[0] + c.slice(1).toLowerCase().replace(/_/g, ' ')
/** Paying the card, or moving money, is not spending. */
export const spent = (t: Tx) => !/^(LOAN_PAYMENTS|LOAN_DISBURSEMENTS|TRANSFER_|INCOME)/.test(t.cat)
const cents = (n: number) => Math.round(n * 100) / 100

/** A bill on the board, as far as finding its payment goes. */
export interface Bill { name: string; amount?: number | null }
const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
/** The same amount, or the bill's name in the shop's and about the same amount, since many bills vary. */
const pays = (t: Tx, b: Bill) => t.amount > 0 && (Math.round(t.amount * 100) === Math.round((b.amount ?? 0) * 100)
  || (plain(b.name).length > 3 && plain(t.name).includes(plain(b.name)) && (!b.amount || Math.abs(t.amount - b.amount) <= b.amount / 4)))

export type Span = 'pay' | 'month' | 'year'

/** `payStart` is the last payday, when one is set. `bills` are those already taken out of
 * that paycheck, and `monthly` those of this month. */
export function spend(feeds: Feed[], T: string, payStart: string | null, bills: Bill[] = [], monthly: Bill[] = []) {
  const cards = feeds.flatMap((f) => f.cards), tx = feeds.flatMap((f) => f.tx).map((t) => (t.cat ? t : { ...t, cat: 'OTHER' })).sort((a, b) => (a.on < b.on ? 1 : a.on > b.on ? -1 : 0)), real = tx.filter(spent)
  const sum = (from: string, to: string, of = real) => cents(of.reduce((n, t) => (t.on >= from && t.on <= to ? n + t.amount : n), 0))
  const month = (back: number) => { const d = D(T.slice(0, 7) + '-01'); d.setUTCMonth(d.getUTCMonth() - back); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}` }
  const first = month(0) + '-01', last = plus(first, -1), before = month(1)
  // As far into last month as this one has come, so that a month just begun is not set against a whole one.
  const then = [before + T.slice(7), last].sort()[0]!
  const now = sum(first, T), was = sum(before + '-01', then)
  const oldest = tx.at(-1)?.on ?? T
  const starts: Record<Span, string> = { pay: payStart ?? plus(T, -14), month: first, year: plus(T, -364) }
  /** Biggest first. What came back as refunds alone is left out. */
  function cats(span: Span) {
    const by = new Map<string, number>()
    for (const t of real) if (t.on >= starts[span] && t.on <= T) by.set(t.cat, (by.get(t.cat) ?? 0) + t.amount)
    const rows = [...by].map(([cat, n]) => ({ cat, sum: cents(n) })).filter((c) => c.sum > 0).sort((a, b) => b.sum - a.sum), total = rows.reduce((n, c) => n + c.sum, 0)
    return rows.map((c) => ({ ...c, part: c.sum / total }))
  }
  /** Spent since then, less the purchases that pay a bill on the board. Each bill is matched once, an exact amount first. */
  function besides(from: string, bills: Bill[]) {
    const mine = real.filter((t) => t.on >= from && t.on <= T), paid = new Set<Tx>(), open = [...bills]
    for (const exact of [true, false]) for (const t of mine) {
      const i = paid.has(t) ? -1 : open.findIndex((b) => (!exact || Math.round(t.amount * 100) === Math.round((b.amount ?? 0) * 100)) && pays(t, b))
      if (i >= 0) { open.splice(i, 1); paid.add(t) }
    }
    return sum(from, T, mine.filter((t) => !paid.has(t)))
  }
  const run = (m: string, days: number) => Array.from({ length: days }, (_, i) => sum(m + '-01', `${m}-${pad(i + 1)}`))
  const owed = cents(cards.reduce((n, c) => n + c.owed, 0)), end = plus(month(-1) + '-01', -1)
  return {
    cards, tx, starts, owed, month: now, pay: sum(starts.pay, T),
    /** Bought on credit since payday and not paid off yet, so it has still to come out of checking. */
    toPay: Math.max(0, Math.min(owed, sum(starts.pay, T, real.filter((t) => cards.some((c) => c.id === t.card && c.cash == null))))),
    besides: besides(starts.pay, bills), free: besides(first, monthly), cash: cents(cards.reduce((n, c) => n + (c.cash ?? 0), 0)), credit: cards.filter((c) => c.cash == null).length,
    change: was > 0 && oldest <= before + '-01' ? Math.round((now / was - 1) * 100) : null,
    top: real.filter((t) => t.on >= first).sort((a, b) => b.amount - a.amount)[0], cats, sum,
    /** Oldest first. None from before the bank's records begin. */
    months: [7, 6, 5, 4, 3, 2, 1, 0].map(month).filter((m) => m >= oldest.slice(0, 7)).map((m) => ({ m, sum: sum(m + '-01', m + '-31') })),
    /** The running total on each day of this month so far, and of all of last month. */
    pace: { now: run(month(0), +T.slice(8)), was: oldest <= before + '-31' ? run(before, +last.slice(8)) : [] },
    /** Days to the end of the month, today counted. */
    daysLeft: diff(end, T) + 1,
  }
}

/** Accounts, or quick links, in the order picked. New ones come last, in the order they came. */
export function inOrder<C extends { id: string }>(cards: C[], order: string[] = []): C[] {
  const at = (c: C) => (order.indexOf(c.id) + 1 || order.length + 1)
  return [...cards].sort((a, b) => at(a) - at(b))
}

/** What can still be spent before payday. With a checking account it starts from what is in it now, and the cards still
 * have to be paid out of that; without one, from the paycheck typed in. `bought` is what has been spent or put on cards. */
export function leftOver(m: { sum: number; left: number | null }, s: ReturnType<typeof spend>) {
  const bank = s.credit < s.cards.length, bought = bank ? s.toPay : s.cards.length ? s.besides : null, start = bank ? s.cash - m.sum : m.left
  return { bank, bought, left: start == null ? null : cents(start - (bought ?? 0)) }
}
