import { useApp, useWidth, vars } from '../app'
import type { BillRow } from '../logic/board'
import { D, diff, fmt, plus } from '../logic/dates'
import { patch, useStore } from '../store'
import { Fold } from './Fold'

export function Money() {
  const { b, open, openId, toggle } = useApp(), { T, money: m, usd, hush } = b, { prefs } = useStore(), n = m.end ? diff(m.end, T) : 0
  const row = (r: BillRow) => (
    <li key={r.b.id + r.d} className={'li' + (r.done ? ' done' : '') + (r.late ? ' over' : '')}>
      <input type="checkbox" checked={r.done} onChange={() => toggle(r.b.id, r.d)} aria-label={r.b.name + ' paid'} />
      <button className="nm" data-ed={r.b.id} onClick={() => openId(r.b.id, r.d)}>{r.b.name}<small>{r.done ? 'Paid' : r.late ? b.lateBy(r.d) : 'Due ' + b.rel(r.d) + (r.b.auto ? ', autopay' : '')}</small></button>
      <span className="am">{r.b.amount != null && usd(r.b.amount)}</span>
    </li>
  )
  return (
    <section id="money" aria-label="Bills and payday">
      <div className="head"><h2>{m.end ? 'Until payday' : 'Bills, next two weeks'}</h2><button className="plus" onClick={() => open({ is: 'edit', id: null, kind: 'bill' })}>Add a bill</button></div>
      {m.end && <PayLine end={m.end} n={n} rows={m.rows} />}
      <p className="tot">
        <b>{usd(m.sum)}</b>still due{m.end && ` in ${n} day${n > 1 ? 's' : ''}`}{m.blank > 0 && `, plus ${m.blank} with no amount`}.{' '}
        <button className="lk" style={{ marginRight: 12 }} onClick={() => (m.end ? openId(b.payday!.id) : open({ is: 'edit', id: null, kind: 'payday' }))}>{m.end ? 'Edit payday' : 'Set your payday'}</button>{' '}
        <button className="lk" onClick={() => patch({ prefs: { ...prefs, hush: !hush } })}>{hush ? 'Show amounts' : 'Hide amounts'}</button>
      </p>
      {m.end && (m.left != null
        ? <p className="tot"><b className={m.left < 0 ? 'beet' : undefined}>{m.left < 0 && '-'}{usd(Math.abs(m.left))}</b>{m.left < 0 ? 'short on' : 'left from'} this paycheck after bills.</p>
        : <p className="q">Add your take-home pay under Edit payday to see what’s left after bills.</p>)}
      <ul>{m.rows.length ? m.rows.map(row) : <li className="none">No bills in this stretch. Try “rent $1500 on the 1st of every month”.</li>}</ul>
      {m.after.length > 0 && <Fold k="after" title={`${m.end ? 'After payday' : 'After that'}, ${m.after.length}`}>{m.after.map(row)}</Fold>}
    </section>
  )
}

/** The same line, in days. The list under it says the same thing for a screen reader. */
function PayLine({ end, n, rows }: { end: string; n: number; rows: BillRow[] }) {
  const { b: { T } } = useApp(), [days, W] = useWidth<HTMLDivElement>()
  const step = Math.max(1, Math.ceil(n / ((W || 66) / 66))), put: [number, number, number][] = []
  const flags = rows.map((r) => {
    const p = Math.max(0, diff(r.d, T)) / n, x = p * W, text = r.b.name + (r.done ? ', paid' : ''), w = text.length * 8.6 + 20
    const right = x + w > W, a = right ? x - w : x
    const level = a < 0 ? undefined : [48, 72, 96, 120].find((v) => !put.some((q) => q[2] === v && a < q[1] && a + w > q[0]))
    if (level) put.push([a, a + w, level])
    return <span key={r.b.id + r.d} className={'bl' + (right ? ' r' : '') + (r.done ? ' p' : '')} style={vars({ '--p': p, '--v': (level ?? 26) + 'px' })}>{level && <span>{text}</span>}</span>
  })
  return (
    <div id="pay" aria-hidden="true" style={vars({ '--ph': Math.max(112, 64 + Math.max(0, ...put.map((q) => q[2]))) + 'px' })}>
      <u />
      <div id="days" ref={days}>
        {Array.from({ length: Math.ceil(n / step) }, (_, j) => j * step).map((i) => (
          <span key={i} className={i ? 'dy' : 'dy z'} style={vars({ '--p': i / n })}>{i ? (n > 7 ? D(plus(T, i)).getUTCDate() : fmt(plus(T, i), { weekday: 'short' })) : 'Today'}</span>
        ))}
        {flags}
        <span className="nd" style={vars({ '--p': 0 })} />
      </div>
      <div className="pd">Payday<span>{fmt(end, { weekday: 'short', month: 'short', day: 'numeric' })}</span></div>
    </div>
  )
}
