import { useApp } from '../app'
import type { BillRow } from '../logic/board'
import { fmt } from '../logic/dates'
import { patch, useStore } from '../store'
import { Fold } from './Fold'

export function Money() {
  const { b, open, openId, toggle } = useApp(), { money: m, usd, hush } = b, { prefs } = useStore()
  const row = (r: BillRow) => (
    <li key={r.b.id + r.d} className={'li' + (r.done ? ' done' : '') + (r.late ? ' over' : '')}>
      <input type="checkbox" checked={r.done} onChange={() => toggle(r.b.id, r.d)} aria-label={r.b.name + (m.after.includes(r) ? ` on ${fmt(r.d, { month: 'short', day: 'numeric' })}` : '') + ' paid'} />
      <button className="nm" data-ed={r.b.id} onClick={() => openId(r.b.id, r.d)}>{r.b.name}<small>{r.done ? 'Paid' : r.late ? b.lateBy(r.d) : 'Due ' + b.rel(r.d) + (r.b.auto ? ', autopay' : '')}</small></button>
      <span className="am">{r.b.amount != null && usd(r.b.amount)}</span>
    </li>
  )
  // One paid today stays, crossed out, so a wrong tap is easy to see. The rest is out of the way.
  const old = m.rows.filter((r) => r.done && r.b.paid?.[r.d] !== b.T), due = m.rows.filter((r) => !old.includes(r)).sort((x, y) => +x.done - +y.done)
  const till = m.end ? 'before payday' : 'in the next two weeks', day = m.end && fmt(m.end, { weekday: 'long', month: 'short', day: 'numeric' }), blank = m.blank > 0 && `, plus ${m.blank} with no amount`
  const pay = b.payday?.amount, gone = m.left != null && pay ? Math.max(0, Math.round((pay - m.left - m.sum) * 100) / 100) : 0
  return (
    <section id="money" aria-label="Budget">
      <div className="head"><h2>Budget</h2><button className="plus" aria-label="Add a bill" title="Add a bill" onClick={() => open({ is: 'edit', id: null, kind: 'bill' })} /></div>
      {m.end && m.left != null
        ? <p className="tot"><b>{usd(Math.abs(m.left))}</b>{m.left < 0 ? 'short after bills' : 'left after bills'}, until payday on {day}</p>
        : <p className="tot"><b>{usd(m.sum)}</b>still due {till}{day && ', ' + day}{blank}</p>}
      {m.end && m.left == null && <p className="q">Add your take-home pay under Edit payday to see what’s left after bills.</p>}
      {m.left != null && !hush && <>
        <div className="bar" aria-hidden="true">{gone > 0 && <i className="gone" style={{ flexGrow: gone }} />}{m.sum > 0 && <i className="owed" style={{ flexGrow: m.sum }} />}{m.left > 0 && <i className="left" style={{ flexGrow: m.left }} />}</div>
        <p className="parts">{gone > 0 && <span><i className="gone" />Paid {usd(gone)}</span>}<span><i className="owed" />Still due {usd(m.sum)}{blank}</span>{m.left > 0 && <span><i className="left" />Left {usd(m.left)}</span>}</p>
      </>}
      <h3>Due {till}</h3>
      <ul id="due">{due.length ? due.map(row) : <li className="none">Nothing {old.length ? 'else is ' : ''}due {till}.{!old.length && !m.after.length && ' Try “rent $1500 on the 1st of every month”.'}</li>}</ul>
      {old.length > 0 && <Fold k="paid" title={`Paid, ${old.length}`}>{old.map(row)}</Fold>}
      {m.after.length > 0 && <Fold k="bills" title={`Later bills, ${m.after.length}`}>{m.after.map(row)}</Fold>}
      <p className="acts">
        <button className="lk" onClick={() => (m.end ? openId(b.payday!.id) : open({ is: 'edit', id: null, kind: 'payday' }))}>{m.end ? 'Edit payday' : 'Set your payday'}</button>
        <button className="lk" onClick={() => patch({ prefs: { ...prefs, hush: !hush } })}>{hush ? 'Show amounts' : 'Hide amounts'}</button>
      </p>
    </section>
  )
}
