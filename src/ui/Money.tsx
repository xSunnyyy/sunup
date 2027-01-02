import { useRef } from 'react'
import { useApp } from '../app'
import type { BillRow } from '../logic/board'
import { fmt } from '../logic/dates'
import { patch, useStore } from '../store'
import { Fold } from './Fold'

/** `spent` is what was bought since payday, besides these bills, when a bank is connected. */
export function Money({ spent }: { spent: number | null }) {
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
  const left = m.left == null ? null : Math.round((m.left - (spent ?? 0)) * 100) / 100, after = spent == null ? 'after bills' : 'after bills and spending'
  const pay = b.payday?.amount, gone = m.left != null && pay ? Math.max(0, Math.round((pay - m.left - m.sum) * 100) / 100) : 0
  return (
    <section id="money" aria-label="Bills">
      <div className="head"><h2>Bills</h2><button className="plus" aria-label="Add a bill" title="Add a bill" onClick={() => open({ is: 'edit', id: null, kind: 'bill' })} /></div>
      <div className="dark hero">{m.end && left != null
        ? <p className="tot"><b>{usd(Math.abs(left))}</b>{left < 0 ? 'short' : 'left'} {after}, until payday on {day}</p>
        : <p className="tot"><b>{usd(m.sum)}</b>still due {till}{day && ', ' + day}{blank}</p>}
      {m.end && m.left == null && <p className="q">Add your take-home pay under Edit payday to see what’s left after bills.</p>}
      {left != null && !hush && <>
        <div className="bar" aria-hidden="true">{gone > 0 && <i className="gone" style={{ flexGrow: gone }} />}{m.sum > 0 && <i className="owed" style={{ flexGrow: m.sum }} />}{!!spent && spent > 0 && <i className="bought" style={{ flexGrow: spent }} />}{left > 0 && <i className="left" style={{ flexGrow: left }} />}</div>
        <p className="parts">{gone > 0 && <span><i className="gone" />Paid {usd(gone)}</span>}<span><i className="owed" />Still due {usd(m.sum)}{blank}</span>{!!spent && spent > 0 && <span><i className="bought" />Spent {usd(spent)}</span>}{left > 0 && <span><i className="left" />Left {usd(left)}</span>}</p>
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
