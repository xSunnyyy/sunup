import { useApp } from '../app'
import type { BillRow } from '../logic/board'
import { fmt } from '../logic/dates'
import { patch, useStore } from '../store'

export function Money() {
  const { b, open, openId, toggle } = useApp(), { money: m, usd, hush } = b, { prefs } = useStore()
  const row = (r: BillRow) => (
    <li key={r.b.id + r.d} className={'li' + (r.done ? ' done' : '') + (r.late ? ' over' : '')}>
      <input type="checkbox" checked={r.done} onChange={() => toggle(r.b.id, r.d)} aria-label={r.b.name + (m.after.includes(r) ? ` on ${fmt(r.d, { month: 'short', day: 'numeric' })}` : '') + ' paid'} />
      <button className="nm" data-ed={r.b.id} onClick={() => openId(r.b.id, r.d)}>{r.b.name}<small>{r.done ? 'Paid' : r.late ? b.lateBy(r.d) : 'Due ' + b.rel(r.d) + (r.b.auto ? ', autopay' : '')}</small></button>
      <span className="am">{r.b.amount != null && usd(r.b.amount)}</span>
    </li>
  )
  const due = [...m.rows].sort((x, y) => +x.done - +y.done)
  return (
    <section id="money" aria-label="Budget">
      <div className="head"><h2>Budget</h2><button className="plus" aria-label="Add a bill" title="Add a bill" onClick={() => open({ is: 'edit', id: null, kind: 'bill' })} /></div>
      <div className="sums">
        <p className="tot"><b>{usd(m.sum)}</b>still due{m.end ? ` before payday, ${fmt(m.end, { weekday: 'long', month: 'short', day: 'numeric' })}` : ' in the next two weeks'}{m.blank > 0 && `, plus ${m.blank} with no amount`}</p>
        {m.end && m.left != null && <p className="tot"><b>{m.left < 0 && '-'}{usd(Math.abs(m.left))}</b>{m.left < 0 ? 'short on this paycheck after bills' : 'left from this paycheck after bills'}</p>}
      </div>
      {m.end && m.left == null && <p className="q">Add your take-home pay under Edit payday to see what’s left after bills.</p>}
      <div className="two">
        <div><h3>Due</h3><ul>{due.length ? due.map(row) : <li className="none">Nothing due{m.end ? ' before payday' : ' in the next two weeks'}. Try “rent $1500 on the 1st of every month”.</li>}</ul></div>
        <div><h3>Not due yet</h3><ul id="after">{m.after.length ? m.after.map(row) : <li className="none">Nothing after that for a month.</li>}</ul></div>
      </div>
      <p className="acts">
        <button className="lk" onClick={() => (m.end ? openId(b.payday!.id) : open({ is: 'edit', id: null, kind: 'payday' }))}>{m.end ? 'Edit payday' : 'Set your payday'}</button>
        <button className="lk" onClick={() => patch({ prefs: { ...prefs, hush: !hush } })}>{hush ? 'Show amounts' : 'Hide amounts'}</button>
      </p>
    </section>
  )
}
