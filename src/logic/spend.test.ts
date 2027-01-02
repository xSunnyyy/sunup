import { describe, expect, it } from 'vitest'
import { catName, inOrder, spend, type Feed, type Tx } from './spend'

const tx = (on: string, amount: number, cat = 'FOOD_AND_DRINK'): Tx => ({ id: on + amount + cat, card: 'c', name: 'Shop', on, amount, cat })
const feed = (...t: Tx[]): Feed => ({ at: 1, cards: [{ id: 'c', name: 'Everyday', owed: 100.1, limit: 1000, free: 899.9, due: null, least: null, bill: null, late: false }], tx: t })

describe('card spending', () => {
  it('counts purchases less refunds, and never a payment to the card', () => {
    const s = spend([feed(tx('2027-03-02', 20.1), tx('2027-03-03', 10.2), tx('2027-03-04', -5), tx('2027-03-05', -400, 'LOAN_PAYMENTS'), tx('2027-03-05', -50, 'TRANSFER_IN'))], '2027-03-10', null)
    expect(s.month).toBe(25.3)
    expect(s.tx).toHaveLength(5)
  })
  it('sets this month against the same stretch of the last one', () => {
    const s = spend([feed(tx('2027-02-01', 40), tx('2027-02-20', 900), tx('2027-03-02', 50), tx('2027-01-05', 1))], '2027-03-10', null)
    expect(s.change).toBe(25)
    // March 31 has no twin in February, and records that begin mid-month prove nothing.
    expect(spend([feed(tx('2027-01-01', 1), tx('2027-02-28', 100), tx('2027-03-31', 50))], '2027-03-31', null).change).toBe(-50)
    expect(spend([feed(tx('2027-02-05', 40), tx('2027-03-02', 50))], '2027-03-10', null).change).toBeNull()
  })
  it('groups by kind, adds both cards, and counts from payday', () => {
    const s = spend([feed(tx('2027-03-01', 60), tx('2027-03-08', 20, 'TRAVEL')), feed(tx('2027-03-09', 20, 'TRAVEL'), tx('2027-03-09', -5, 'MEDICAL'))], '2027-03-10', '2027-03-05')
    expect(s.owed).toBe(200.2)
    expect(s.pay).toBe(35)
    expect(s.cats('month').map((c) => [c.cat, c.sum, c.part])).toEqual([['FOOD_AND_DRINK', 60, 0.6], ['TRAVEL', 40, 0.4]])
    expect(s.cats('pay').map((c) => c.cat)).toEqual(['TRAVEL'])
  })
  it('lists months across a new year, from where the records begin', () => {
    const s = spend([feed(tx('2026-11-20', 5), tx('2027-01-02', 7))], '2027-01-31', null)
    expect(s.months).toEqual([{ m: '2026-11', sum: 5 }, { m: '2026-12', sum: 0 }, { m: '2027-01', sum: 7 }])
    expect(s.daysLeft).toBe(1)
    expect(spend([], '2027-02-10', null)).toMatchObject({ month: 0, owed: 0, daysLeft: 19, change: null })
  })
  it('counts spending from checking, but not as owed', () => {
    const chk: Feed = { at: 1, cards: [{ ...feed().cards[0]!, id: 'k', owed: 0, cash: 500 }], tx: [{ ...tx('2027-03-08', 30), card: 'k' }, { ...tx('2027-03-08', 90, 'LOAN_PAYMENTS'), card: 'k' }, { ...tx('2027-03-08', -900, 'INCOME'), card: 'k' }] }
    expect(spend([feed(tx('2027-03-09', 20)), chk], '2027-03-10', '2027-03-05')).toMatchObject({ month: 50, pay: 50, besides: 50, toPay: 20, owed: 100.1, cash: 500, credit: 1 })
  })
  it('takes no more off for cards than is owed on them', () => {
    expect(spend([feed(tx('2027-03-09', 900))], '2027-03-10', '2027-03-05').toPay).toBe(100.1)
  })
  it('takes a bill out of the paycheck once, however it was paid', () => {
    const f = [feed(tx('2027-03-06', 60.1, 'RENT_AND_UTILITIES'), tx('2027-03-07', 60.1), tx('2027-03-08', 5), tx('2027-03-01', 12))]
    expect(spend(f, '2027-03-10', '2027-03-05', [{ name: 'Rent', amount: 60.1 }, { name: 'Gym', amount: 12 }]).besides).toBe(65.1)
    expect(spend(f, '2027-03-10', '2027-03-05').besides).toBe(125.2)
  })
  it('knows a bill by its name when the amount varies, and leaves this month’s out of the limit', () => {
    const at = (name: string, amount: number, on = '2027-03-06'): Tx => ({ ...tx(on, amount), name })
    const f = [feed(at('CITY WATER DEPT', 63.12), at('Corner Market', 20), at('City Water', 300), at('Film Stream', 14))]
    const bills = [{ name: 'City Water', amount: 60 }, { name: 'Film stream', amount: null }, { name: 'Gym', amount: 45 }]
    const s = spend(f, '2027-03-10', '2027-03-05', [], bills)
    expect([s.month, s.free, s.besides]).toEqual([397.12, 320, 397.12])
  })
  it('names a kind it has not met', () => { expect([catName('PET_CARE'), catName('GENERAL_MERCHANDISE'), catName('')]).toEqual(['Pet care', 'Shopping', 'Other']) })
})

it('puts accounts in the order picked, new ones last', () => {
  const of = (order?: string[]) => inOrder([{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }], order).map((c) => c.id).join('')
  expect([of(), of(['c', 'gone', 'a'])]).toEqual(['abcd', 'cabd'])
})
