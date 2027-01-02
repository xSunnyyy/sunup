import { useRef, type ReactNode } from 'react'
import { calm, useApp } from '../app'
import type { BillRow } from '../logic/board'
import { diff, fmt } from '../logic/dates'
import { leftOver, type spend } from '../logic/spend'
import { patch, useStore } from '../store'
import { Fold } from './Fold'

export function Money({ s }: { s: ReturnType<typeof spend> }) {
  const { b, open, openId, toggle } = useApp(), { money: m, usd, hush } = b, { prefs } = useStore()
  // A ticked bill moves to the other list, so the keyboard is put back at the top of this one.
  const head = useRef<HTMLHeadingElement>(null), tick = (r: BillRow) => { toggle(r.b.id, r.d); if (!m.after.includes(r)) head.current?.focus({ preventScroll: true }) }
  const row = (r: BillRow) => (
    <li key={r.b.id + r.d} className={'li' + (r.done ? ' done' : '') + (r.late ? ' over' : '')}>
      <input type="checkbox" checked={r.done} onChange={() => tick(r)} aria-label={r.b.name + (m.after.includes(r) ? ` on ${fmt(r.d, { month: 'short', day: 'numeric' })}` : '') + ' paid'} />
      <button className="nm" data-ed={r.b.id} onClick={() => openId(r.b.id, r.d)}>{r.b.name}<small>{r.done ? 'Paid' : r.late ? lateBy(r.d) : 'Due ' + rel(r.d) + (r.b.auto ? ', autopay' : '')}</small></button>
      <span className="am">{r.b.amount != null && usd(r.b.amount)}</span>
    </li>
  )
  const paid = m.rows.filter((r) => r.done), due = m.un
  const { T, rel, lateBy } = b, till = m.end ? 'before payday' : 'in the next two weeks', blank = m.blank > 0 && `, plus ${m.blank} with no amount`
  const { bank, bought, left } = leftOver(m, s), pay = b.payday?.amount, gone = !bank && m.left != null && pay ? Math.max(0, Math.round((pay - m.left - m.sum) * 100) / 100) : 0
  const togo = m.end ? diff(m.end, T) : 0, day = m.last ? diff(T, m.last) + 1 : 0, all = m.end && m.last ? diff(m.end, m.last) : 0
  // Bills are left out of the pace, or the day the rent goes out would look like a spree.
  const rate = s.cards.length && day ? Math.max(0, s.besides) / day : null, each = left != null && left > 0 && togo ? left / togo : 0
  const late = m.un.filter((r) => r.late).length, state = left != null && left < 0 ? 'Short' : late ? `${late} bill${late > 1 ? 's' : ''} overdue` : left == null || rate == null || !togo ? '' : rate <= each ? 'On track' : 'Spending fast'
  const next = due[0] ?? m.after.find((r) => !r.done), tills = s.cards.filter((c) => c.cash != null)
  const pill = (name: ReactNode, sum: string) => <li className="pill"><span>{name}</span> <b>{sum}</b></li>
  const cell = (name: string, what: ReactNode) => <li><small>{name}</small><b>{what}</b></li>
  return (
    <section id="money" aria-label="Bills">
      <div className="head"><h2>Bills</h2><button className="plus" aria-label="Add a bill" title="Add a bill" onClick={() => open({ is: 'edit', id: null, kind: 'bill' })} /></div>
      <div className="hero">
        <p className="tot"><small>{left == null ? 'Bills due' : left < 0 ? 'Short before payday' : 'Left to spend'}</small><b>{usd(left == null ? m.sum : Math.abs(left))}</b>
          {m.end ? `${togo} day${togo > 1 ? 's' : ''} to payday` : 'in the next two weeks'}{left == null ? blank : each > 0 && !hush && `, about ${usd(Math.floor(each * 100) / 100)} a day`}</p>
        {state && <p className="state">{state}</p>}
        {left != null && <ul className="pills">
          <li><button className="pill" onClick={() => (bank ? document.getElementById('cards')?.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth' }) : openId(b.payday!.id))}><span>{bank ? (tills.length === 1 ? tills[0]!.name : 'In checking') : 'Your paycheck'}</span><i aria-hidden="true" /> <b>{usd(bank ? s.cash : pay!)}</b></button></li>
          {gone > 0 && pill('Bills paid', '−' + usd(gone))}
          {(m.sum > 0 || blank) && pill(<>Bills still due{blank}</>, '−' + usd(m.sum))}
          {!!bought && bought > 0 && pill(bank ? 'On cards since payday' : 'Spent', '−' + usd(bought))}
        </ul>}
        <ul className="cells">
          {next && cell('Next bill', <>{next.b.name}, {next.late ? lateBy(next.d) : rel(next.d)}</>)}
          {s.cards.length > 0 && cell('Spent today', usd(Math.max(0, s.sum(T, T))))}
          {m.end && cell('Next payday', fmt(m.end, { month: 'short', day: 'numeric' }))}
        </ul>
        {all > 0 && <div className="period"><p><span>Day {day} of {all}</span>{rate != null && <span>{usd(Math.round(rate * 100) / 100)} a day so far, besides bills</span>}</p><span className="line" aria-hidden="true"><i style={{ width: `${Math.min(100, (day / all) * 100)}%` }} /></span></div>}
        {m.end && left == null && <p className="q">Add your take-home pay under Edit payday to see what’s left after bills.</p>}
      </div>
      <h3 ref={head} tabIndex={-1}>Due {till}</h3>
      <ul id="due">{due.length ? due.map(row) : <li className="none">{paid.length ? `Everything due ${till} is paid.` : `Nothing due ${till}.`}{!paid.length && !m.after.length && ' Press + to add a bill.'}</li>}</ul>
      {paid.length > 0 && <Fold k="paid" title={`Paid, ${paid.length}`}>{paid.map(row)}</Fold>}
      {m.after.length > 0 && <Fold k="bills" title={`Later bills, ${m.after.length}`}>{m.after.map(row)}</Fold>}
      <p className="acts">
        <button className="lk" onClick={() => (m.end ? openId(b.payday!.id) : open({ is: 'edit', id: null, kind: 'payday' }))}>{m.end ? 'Edit payday' : 'Set your payday'}</button>
        <button className="lk" onClick={() => patch({ prefs: { ...prefs, hush: !hush } })}>{hush ? 'Show amounts' : 'Hide amounts'}</button>
      </p>
    </section>
  )
}
