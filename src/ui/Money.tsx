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
  const step = Math.max(1, Math.ceil(n / ((W || 66) / 66))), put: { a: number; z: number; x: number; v: number }[] = []
  const at = (r: BillRow) => Math.max(0, diff(r.d, T)) / n
  // What is paid is only a mark. What is still due is named, once for each day.
  const due = rows.filter((r) => !r.done), flags = [...new Set(due.map(at))].sort((a, b) => b - a).map((p) => {
    const on = due.filter((r) => at(r) === p), [one, two] = on.map((r) => r.b.name), text = on.length > 2 ? `${one} and ${on.length - 1} more` : on.length > 1 ? `${one} and ${two}` : one!
    const x = p * W, w = text.length * 8.6 + 20
    // From the last day back, each name goes on the lowest row where no name or stem is in the way.
    // Rows above the first may run on over the payday box, which is 122 px wide.
    const spot = [false, true].flatMap((left) => [40, 64, 88, 112, 136].map((v) => ({ left, v, x, a: left ? x - w : x, z: left ? x : x + w })))
      .find(({ v, a, z }) => a >= 0 && z <= (v > 40 ? W + 122 : W) && !put.some((q) => (q.v === v && a < q.z && z > q.a) || (q.v > v && q.x > a && q.x < z) || (q.v < v && x > q.a && x < q.z)))
    if (spot) put.push(spot)
    return <span key={p} className={'bl' + (spot?.left ? ' r' : '')} style={vars({ '--p': p, '--v': (spot?.v ?? 22) + 'px' })}>{spot && <span>{text}</span>}</span>
  })
  return (
    <div id="pay" aria-hidden="true" style={vars({ '--ph': Math.max(88, 56 + Math.max(0, ...put.map((q) => q.v))) + 'px' })}>
      <u />
      <div id="days" ref={days}>
        {Array.from({ length: Math.ceil(n / step) }, (_, j) => j * step).map((i) => (
          <span key={i} className={i ? 'dy' : 'dy z'} style={vars({ '--p': i / n })}>{i ? (n > 7 ? D(plus(T, i)).getUTCDate() : fmt(plus(T, i), { weekday: 'short' })) : 'Today'}</span>
        ))}
        {rows.filter((r) => r.done).map((r) => <span key={r.b.id + r.d} className="bl p" style={vars({ '--p': at(r), '--v': '14px' })} />)}
        {flags}
        <span className="nd" style={vars({ '--p': 0 })} />
      </div>
      <div className="pd">Payday<span>{fmt(end, { weekday: 'short', month: 'short', day: 'numeric' })}</span></div>
    </div>
  )
}
