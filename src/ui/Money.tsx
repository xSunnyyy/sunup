import { useRef } from 'react'
import { useApp } from '../app'
import type { BillRow } from '../logic/board'
import { fmt } from '../logic/dates'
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
      <button className="nm" data-ed={r.b.id} onClick={() => openId(r.b.id, r.d)}>{r.b.name}<small>{r.done ? 'Paid' : r.late ? b.lateBy(r.d) : 'Due ' + b.rel(r.d) + (r.b.auto ? ', autopay' : '')}</small></button>
      <span className="am">{r.b.amount != null && usd(r.b.amount)}</span>
    </li>
  )
  const paid = m.rows.filter((r) => r.done), due = m.un
  const till = m.end ? 'before payday' : 'in the next two weeks', day = m.end && fmt(m.end, { weekday: 'long', month: 'short', day: 'numeric' }), blank = m.blank > 0 && `, plus ${m.blank} with no amount`
  const { bank, bought: spent, left } = leftOver(m, s), after = bank ? 'after bills and cards' : spent == null ? 'after bills' : 'after bills and spending'
  const pay = b.payday?.amount, gone = !bank && m.left != null && pay ? Math.max(0, Math.round((pay - m.left - m.sum) * 100) / 100) : 0
  return (
    <section id="money" aria-label="Bills">
      <div className="head"><h2>Bills</h2><button className="plus" aria-label="Add a bill" title="Add a bill" onClick={() => open({ is: 'edit', id: null, kind: 'bill' })} /></div>
      <div className="hero">{left != null
        ? <p className="tot"><b>{usd(Math.abs(left))}</b>{left < 0 ? 'short' : 'left'} {after}, {day ? `until payday on ${day}` : 'for the next two weeks'}</p>
        : <p className="tot"><b>{usd(m.sum)}</b>still due {till}{day && ', ' + day}{blank}</p>}
      {m.end && left == null && <p className="q">Add your take-home pay under Edit payday to see what’s left after bills.</p>}
      {left != null && !hush && <>
        <div className="bar" aria-hidden="true">{gone > 0 && <i className="gone" style={{ flexGrow: gone }} />}{m.sum > 0 && <i className="owed" style={{ flexGrow: m.sum }} />}{!!spent && spent > 0 && <i className="bought" style={{ flexGrow: spent }} />}{left > 0 && <i className="left" style={{ flexGrow: left }} />}</div>
        <ul className="sum">
          <li><span>{bank ? 'In checking now' : 'Your paycheck'}</span><b>{usd(bank ? s.cash : pay!)}</b></li>
          {gone > 0 && <li><span><i className="gone" />Bills paid</span><b>−{usd(gone)}</b></li>}
          <li><span><i className="owed" />Bills still due{blank}</span><b>−{usd(m.sum)}</b></li>
          {!!spent && spent > 0 && <li><span><i className="bought" />{bank ? 'On cards since payday' : 'Spent'}</span><b>−{usd(spent)}</b></li>}
          <li><span>{left > 0 && <i className="left" />}{left < 0 ? 'Short' : 'Left'}</span><b>{usd(Math.abs(left))}</b></li>
        </ul>
      </>}
      </div>
      <h3 ref={head} tabIndex={-1}>Due {till}</h3>
      <ul id="due">{due.length ? due.map(row) : <li className="none">{paid.length ? `Everything due ${till} is paid.` : `Nothing due ${till}.`}{!paid.length && !m.after.length && ' Try “rent $1500 on the 1st of every month”.'}</li>}</ul>
      {paid.length > 0 && <Fold k="paid" title={`Paid, ${paid.length}`}>{paid.map(row)}</Fold>}
      {m.after.length > 0 && <Fold k="bills" title={`Later bills, ${m.after.length}`}>{m.after.map(row)}</Fold>}
      <p className="acts">
        <button className="lk" onClick={() => (m.end ? openId(b.payday!.id) : open({ is: 'edit', id: null, kind: 'payday' }))}>{m.end ? 'Edit payday' : 'Set your payday'}</button>
        <button className="lk" onClick={() => patch({ prefs: { ...prefs, hush: !hush } })}>{hush ? 'Show amounts' : 'Hide amounts'}</button>
      </p>
    </section>
  )
}
