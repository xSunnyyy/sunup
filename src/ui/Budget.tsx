import { useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { useApp, useMedia } from '../app'
import { connectBank, dropBank, syncCards, useMine, when } from '../cards'
import { clock, fmt, plus } from '../logic/dates'
import { catName, inOrder, spend, type Card, type Span, type Tx } from '../logic/spend'
import { newId, patch, useStore } from '../store'
import { Icon } from './Day'
import { Money } from './Money'

type Sums = ReturnType<typeof spend> & { T: string }
const SPANS: [Span, string][] = [['pay', 'Since payday'], ['month', 'This month'], ['year', '12 months']]
const Pane = ({ id, label, title, aside, children }: { id: string; label: string; title?: ReactNode; aside?: ReactNode; children: ReactNode }) => (
  <section id={id} className="pane" aria-label={label}><div className="head"><h2>{title ?? label}</h2>{aside}</div>{children}</section>
)
/** Buttons of which one is on. */
function Pick<K extends string>({ label, of, on, set }: { label: string; of: [K, string][]; on: K; set: (k: K) => void }) {
  return <div className="seg" role="group" aria-label={label}>{of.map(([k, t]) => <button key={k} aria-pressed={k === on} onClick={() => set(k)}>{t}</button>)}</div>
}
const Row = ({ name, sub, children }: { name: ReactNode; sub?: ReactNode; children: ReactNode }) => <li className="fact"><span>{name}{sub && <small>{sub}</small>}</span><b>{children}</b></li>

export function Budget() {
  const { b } = useApp(), { cards, banks, prefs } = useStore(), mine = useMine(), has = Object.keys(banks).length > 0, [cat, setCat] = useState(''), [since, setSince] = useState<Span | ''>(''), [buys, setBuys] = useState(false)
  const sums = spend(Object.values(cards), b.T, b.money.last, b.money.counted, b.money.month), s = { ...sums, T: b.T, cards: inOrder(sums.cards, prefs.accounts).map((c) => ({ ...c, name: prefs.names?.[c.id] ?? c.name })) }, full = s.cards.length > 0
  return (
    <main id="tab-budget" className={full ? 'full' : undefined}>
      <div className="stack"><Money s={s} />{full && <Limit s={s} />}<Goals /></div>
      {full ? <div className="rest">
        <Pulse s={s} />
        <Pace s={s} /><Months s={s} />
        <Cats s={s} cat={cat} pick={(c, span) => { setCat(c); setSince(c && span); if (c) setBuys(true) }} /><Cards s={s} mine={mine} />
      </div> : (has || mine) && <Cards s={s} mine={mine} />}
      {full && <Recent on={buys} flip={() => setBuys(!buys)} s={s} cat={cat} setCat={setCat} since={since} setSince={setSince} />}
    </main>
  )
}

/** What is where, in the colors those things have everywhere else. */
function Pulse({ s }: { s: Sums }) {
  const { b: { usd, T, payday } } = useApp(), c = s.change, n = s.cards.length - s.credit, many = (k: number, w: string) => `${k} ${w}${k > 1 ? 's' : ''}`
  const tile = (look: string, is: 'market' | 'payday' | 'bill' | 'event', name: string, sum: number, sub: string) => <li className={'stat ' + look}><span className="tl"><Icon is={is} />{name}</span><b>{usd(sum)}</b><small>{sub}</small></li>
  return (
    <ul id="pulse" className="tiles" aria-label="Your money at a glance">
      {tile('event', 'market', `Spent in ${fmt(T, { month: 'long' })}`, s.month, c == null ? 'so far' : c ? `${Math.abs(c)}% ${c > 0 ? 'more' : 'less'} than this time last month` : 'the same as this time last month')}
      {tile('plain', 'event', 'Spent', s.pay, payday ? 'since payday' : 'in the last two weeks')}
      {s.credit > 0 && tile('bill', 'payday', 'Owed on cards', s.owed, `on ${many(s.credit, 'card')}`)}
      {n > 0 && tile('task', 'bill', 'In checking', s.cash, `in ${many(n, 'account')}`)}
    </ul>
  )
}

/** This month's running total against last month's, day by day. */
function Pace({ s }: { s: Sums }) {
  const { b: { usd, T, hush } } = useApp(), { now, was } = s.pace, top = Math.max(1, ...now, ...was), at = now.at(-1) ?? 0, then = was[Math.min(now.length, was.length) - 1]
  const x = (i: number) => (i / 30) * 100, y = (n: number) => 100 - (Math.max(0, n) / top) * 94, line = (a: number[]) => a.map((n, i) => `${i ? 'L' : 'M'}${x(i)} ${y(n)}`).join('')
  const name = fmt(T, { month: 'long' }), old = fmt(plus(T.slice(0, 8) + '01', -1), { month: 'long' })
  return (
    <Pane id="pace" label="Money going out">
      <p className="q">{then != null ? `${usd(at)} by day ${now.length}. In ${old} it was ${usd(then)}.` : `${usd(at)} so far in ${name}.`}</p>
      <div className="plot inset" aria-hidden="true">
        <div>{!hush && [1, 0.5].map((k) => <span key={k} className="tick" style={{ top: `${y(top * k)}%` }}>{usd(Math.round(top * k))}</span>)}<svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <path className="grid2" d={`M0 ${y(top)}H100M0 ${y(top / 2)}H100M0 100H100`} />
          {now.length > 1 && <path className="area" d={`${line(now)}V100H0Z`} />}
          {was.length > 1 && <path className="was" d={line(was)} />}
          {now.length > 1 && <path className="now" d={line(now)} />}
        </svg><i style={{ left: `${x(now.length - 1)}%`, top: `${y(at)}%` }} /></div>
        <p className="dom">{[1, 8, 15, 22, 29].map((d) => <span key={d} style={{ left: `${x(d - 1)}%` }}>{d}</span>)}</p>
      </div>
      <p className="parts"><span><i className="this" />{name}</span>{was.length > 0 && <span><i className="that" />{old}</span>}{s.top && <span className="q">Biggest purchase: {s.top.name}, {usd(s.top.amount)}</span>}</p>
    </Pane>
  )
}

function Months({ s }: { s: Sums }) {
  const { b: { usd, T } } = useApp(), [on, set] = useState(T.slice(0, 7)), max = Math.max(1, ...s.months.map((m) => m.sum)), x = s.months.find((m) => m.m === on) ?? s.months.at(-1)
  const name = (m: string, month: 'short' | 'long') => fmt(m + '-01', { month })
  return (
    <Pane id="months" label="Month by month">
      {x && <p className="q">{usd(x.sum)} spent in {name(x.m, 'long')}{x.m === T.slice(0, 7) && ' so far'}</p>}
      <div className="bars inset">{s.months.map((m) => (
        <button key={m.m} aria-pressed={m === x} aria-label={`${name(m.m, 'long')}, ${usd(m.sum)}`} onClick={() => set(m.m)}>
          <span><i style={{ height: `${Math.max(2, (Math.max(0, m.sum) / max) * 100)}%` }} /></span>{name(m.m, 'short')}
        </button>
      ))}</div>
    </Pane>
  )
}

function Cats({ s, cat, pick }: { s: Sums; cat: string; pick: (c: string, span: Span) => void }) {
  const { b: { usd, payday } } = useApp(), [picked, setSpan] = useState<Span | null>(null), span = picked && (payday || picked !== 'pay') ? picked : payday ? 'pay' : 'month'
  const all = s.cats(span), rows = all.length > 6 ? all.slice(0, 5) : all, rest = all.slice(rows.length), net = s.sum(s.starts[span], s.T), back = Math.round((all.reduce((n, c) => n + c.sum, 0) - net) * 100) / 100
  const parts = [...rows, ...(rest.length ? [{ cat: null, sum: rest.reduce((n, c) => n + c.sum, 0), part: rest.reduce((n, c) => n + c.part, 0) }] : [])]
  let at = 0
  return (
    <Pane id="cats" label="Where it goes">
      <Pick label="Time" of={payday ? SPANS : SPANS.slice(1)} on={span} set={(k) => { setSpan(k); if (cat) pick(cat, k) }} />
      {all.length ? <>
        <div className="ring inset">
          <svg viewBox="0 0 42 42" aria-hidden="true">{parts.map((p, i) => { const el = <circle key={i} className={'c' + i} cx="21" cy="21" r="17" pathLength="100" strokeDasharray={`${Math.max(0.5, p.part * 100 - (parts.length > 1 ? 1.2 : 0))} 100`} strokeDashoffset={-at} />; at += p.part * 100; return el })}</svg>
<p className="tot"><small>Spent</small><b>{usd(net)}</b></p>
        </div>
        <ul>{parts.map((p, i) => {
          const inside = <><i className={'c' + i} /><span>{p.cat == null ? 'Everything else' : catName(p.cat)}</span><b>{usd(Math.round(p.sum * 100) / 100)}</b><small>{Math.round(p.part * 100)}%</small></>
          return <li key={i}>{p.cat == null ? <div className="cat">{inside}</div> : <button className="cat" aria-pressed={cat === p.cat} title="Show these purchases" onClick={() => pick(cat === p.cat ? '' : p.cat!, span)}>{inside}</button>}</li>
        })}{back > 0 && <li><div className="cat"><i /><span>Refunds</span><b>−{usd(back)}</b><small /></div></li>}</ul>
      </> : <p className="none">Nothing spent in this time.</p>}
    </Pane>
  )
}

function Goals() {
  const { b: { goals, usd, rel }, open, openId } = useApp(), sum = (k: 'saved' | 'amount') => goals.reduce((n, g) => n + (g[k] ?? 0), 0)
  return (
    <Pane id="goals" label="Savings goals" aside={<button className="plus" aria-label="Add a savings goal" title="Add a savings goal" onClick={() => open({ is: 'edit', id: null, kind: 'goal' })} />}>
      {goals.length > 1 && <p className="q">{usd(sum('saved'))} saved of {usd(sum('amount'))}</p>}
      {goals.length ? <ul>{goals.map((g) => {
        const has = g.saved ?? 0, want = g.amount ?? 0, part = want ? Math.min(1, has / want) : 0
        return <li key={g.id}><button className="goal inset" data-ed={g.id} onClick={() => openId(g.id)}>
          <span className="two"><b>{g.name}</b><b>{usd(has)}</b></span>
          <span className="two q"><span>{want > has ? `${usd(Math.round((want - has) * 100) / 100)} to go` : 'Reached'}{g.date && want > has && `, by ${rel(g.date)}`}</span><span>of {usd(want)}, {Math.floor(part * 100)}%</span></span>
          <span className="track" aria-hidden="true"><i style={{ width: `${part * 100}%` }} /></span>
        </button></li>
      })}</ul> : <p className="none">Saving for something? Add what it costs and what you have so far.</p>}
    </Pane>
  )
}

function Cards({ s, mine }: { s: Sums; mine: boolean }) {
  const { b: { usd, rel, hush, T }, toast, commit } = useApp(), { cards, banks, items, prefs } = useStore(), touch = useMedia('(pointer:coarse)')
  const [pick, setPick] = useState(''), [busy, setBusy] = useState(false), [bad, setBad] = useState(''), [sure, setSure] = useState(false), [sort, setSort] = useState(false), [naming, setNaming] = useState(false), list = useRef<HTMLUListElement>(null)
  function move(i: number, by: number) {
    const ids = s.cards.map((c) => c.id), [id] = ids.splice(i, 1)
    ids.splice(i + by, 0, id!)
    flushSync(() => patch({ prefs: { ...prefs, accounts: ids } }))
    // The keyboard stays on the account that moved, on the other arrow once it can go no further.
    const at = list.current?.children[i + by]?.querySelectorAll('button')
    ;[...(at ?? [])].sort((a) => (a.dataset.by === String(by) ? -1 : 1)).find((x) => !x.disabled)?.focus()
  }
  const card = s.cards.find((c) => c.id === pick) ?? s.cards[0], bankOf = (c: Card) => Object.keys(cards).find((id) => cards[id]!.cards.some((x) => x.id === c.id))
  const bank = card && bankOf(card), name = bank ? banks[bank]?.name : '', at = Math.max(0, ...Object.values(cards).map((f) => f.at)), t = at ? when(at) : null
  const run = async (f: () => Promise<string>) => { setBusy(true); setBad(''); setBad(await f()); setBusy(false) }
  const troubled = Object.entries(banks).map(([id, k]) => ({ id, name: k.name, bad: cards[id]?.bad, new: !cards[id] })).filter((k) => k.bad || k.new)
  const given = card && Object.values(cards).flatMap((f) => f.cards).find((c) => c.id === card.id)?.name
  function rename(text: string) {
    const name = text.trim(), { [card!.id]: _, ...rest } = prefs.names ?? {}
    patch({ prefs: { ...prefs, names: name && name !== given ? { ...rest, [card!.id]: name } : rest } })
    setNaming(false)
  }
  // A bill added before the account was renamed still counts.
  const billed = card && Object.values(items).some((v) => v.kind === 'bill' && (v.name === card.name || v.name === given) && (v.repeat || v.date === card.due))
  return (
    <Pane id="cards" label="Your accounts" title={<>Your accounts {s.cards.length > 0 && <span className="q">({s.cards.length})</span>}</>} aside={mine && !touch && Object.keys(banks).length > 0 && <button className="plus" aria-label="Connect another bank" title="Connect another bank" disabled={busy} onClick={() => void run(() => connectBank())} />}>
      {!Object.keys(banks).length && <>
        <p>See your balances, what you bought and where the money goes. Plaid reads your cards and checking for this board. It can’t pay or move anything.</p>
        {touch ? <p className="q">Connect them on a computer, and they show up here too.</p> : <div className="act"><button className="fill" disabled={busy} onClick={() => void run(() => connectBank())}>{busy ? 'Opening Plaid' : 'Connect a bank'}</button></div>}
        <p className="q">Plaid’s free plan has 10 connections in all. Disconnecting one doesn’t give it back.</p>
      </>}
      <div role="status">{troubled.map((k) => <p key={k.id} className="note">{k.bad === 'again' ? <><span className="bad">{k.name} needs you to sign in again.</span>{touch ? ' Do it on a computer.' : <button className="lk" disabled={busy} onClick={() => void run(() => connectBank(k.id))}>Sign in</button>}</>
        : k.bad === 'wait' || k.new ? `Getting your purchases from ${k.name}. The first time takes a few minutes.`
          : k.bad === 'key' ? `${k.name} can’t be opened, because CARDS_KEY was changed in Vercel. Put the old one back.` : <>{k.name} didn’t answer. <button className="lk" onClick={() => void syncCards(true)}>Retry</button></>}</p>)}</div>
      {bad && <p role="alert">{bad}</p>}
      {card && <>
        <div className="face"><span>{name}</span>{naming ? <form key={card.id} onSubmit={(e) => { e.preventDefault(); rename(String(new FormData(e.currentTarget).get('name'))) }} onKeyDown={(e) => { if (e.key === 'Escape') setNaming(false) }}>
          <input name="name" aria-label="Account name" defaultValue={card.name} placeholder={given} maxLength={40} autoComplete="off" autoFocus onFocus={(e) => e.target.select()} />
          <button className="fill">Save</button><button type="button" onClick={() => setNaming(false)}>Cancel</button><small>Leave it empty to go back to {given}.</small></form> : <b>{card.name}</b>}<p className="tot"><b>{usd(card.cash ?? card.owed)}</b>{card.cash != null ? 'in the account' : 'owed'}{card.limit ? ` of a ${usd(card.limit)} limit` : ''}</p>
          {!!card.limit && !hush && <span className="track" aria-hidden="true"><i style={{ width: `${Math.min(100, Math.max(0, (card.owed / card.limit) * 100))}%` }} /></span>}</div>
        {s.cards.length > 1 && <ul className="picks" ref={list}>{s.cards.map((c, i) => sort ? <li key={c.id} className="mv"><span>{c.name}</span>{[-1, 1].map((by) => <button key={by} data-by={by} aria-label={`Move ${c.name} ${by < 0 ? 'up' : 'down'}`} disabled={!s.cards[i + by]} onClick={() => move(i, by)} />)}</li> : <li key={c.id}><button aria-pressed={c === card} onClick={() => { setPick(c.id); setSure(false); setNaming(false) }}><span>{c.name}{c.cash != null && <small>Checking</small>}</span><b>{usd(c.cash ?? c.owed)}</b></button></li>)}</ul>}
        {card.due && <ul><Row name={card.late ? <span className="bad">Payment overdue</span> : 'Payment due'} sub={card.least != null && `At least ${usd(card.least)}`}>{rel(card.due)}</Row>{card.bill != null && <Row name="Last statement">{usd(card.bill)}</Row>}</ul>}
        <p className="acts">
          {s.cards.length > 1 && <button className="lk" onClick={() => setSort(!sort)}>{sort ? 'Done' : 'Reorder'}</button>}
          {!naming && <button className="lk" onClick={() => setNaming(true)}>Rename</button>}
          {card.due && card.due >= T && !billed && <button className="lk" onClick={() => commit([[newId(), { kind: 'bill', name: card.name, date: card.due!, amount: card.bill ?? card.least, repeat: '', paid: {}, at: Date.now() }]], 'Added to your bills')}>Add to bills</button>}
          {t && <button className="lk" onClick={() => void syncCards(true)}>Refresh</button>}
          {bank && !sure && <button className="lk" onClick={() => setSure(true)}>Disconnect {name}</button>}
        </p>
        {sure && bank && <div role="alert"><p>Its accounts and purchases leave all your devices. Connecting {name} again later uses another of your 10 connections.</p>
          <div className="act"><button disabled={busy} onClick={() => void run(async () => { const e = await dropBank(bank); if (!e) { setSure(false); toast(`Disconnected ${name}`) } return e })}>Disconnect</button><button className="ok" onClick={() => setSure(false)}>Keep it</button></div></div>}
        {t && <p className="q">Updated {t.T === T ? '' : rel(t.T) + ' at '}{clock(t.N)}. Banks send news a few times a day.</p>}
      </>}
    </Pane>
  )
}

function Recent({ on, flip, s, cat, setCat, since, setSince }: { on: boolean; flip: () => void; s: Sums; cat: string; setCat: (c: string) => void; since: Span | ''; setSince: (k: Span | '') => void }) {
  const { b: { usd, rel, payday } } = useApp(), [q, setQ] = useState(''), [card, setCard] = useState(''), [n, setN] = useState(8), list = useRef<HTMLUListElement>(null)
  const names = new Map(s.cards.map((c) => [c.id, c.name])), words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const hits = s.tx.filter((t) => (!card || t.card === card) && (!cat || t.cat === cat) && (!since || t.on >= s.starts[since]) && words.every((w) => t.name.toLowerCase().includes(w)))
  const kinds = [...new Set(s.tx.map((t) => t.cat))].sort((a, b) => catName(a).localeCompare(catName(b)))
  const day = (t: Tx) => { const r = rel(t.on); return r === 'today' || r === 'yesterday' ? r[0]!.toUpperCase() + r.slice(1) : fmt(t.on, { month: 'short', day: 'numeric' }) }
  return (
    <Pane id="recent" label="Recent purchases" title={<button className="fold" aria-expanded={on} onClick={flip}>Recent purchases {s.tx.length > 0 && <span className="q">({s.tx.length})</span>}</button>}>
      {on && <>
      <div className="sift">
        <input type="search" aria-label="Search purchases" placeholder="Search" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label="Kind" value={cat} onChange={(e) => setCat(e.target.value)}><option value="">Every kind</option>{kinds.filter(Boolean).map((k) => <option key={k} value={k}>{catName(k)}</option>)}</select>
        <select aria-label="Time" value={since} onChange={(e) => setSince(e.target.value as Span | '')}><option value="">Any time</option>{(payday ? SPANS : SPANS.slice(1)).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
        {s.cards.length > 1 && <select aria-label="Account" value={card} onChange={(e) => setCard(e.target.value)}><option value="">Every account</option>{s.cards.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}
      </div>
      <p className="buy cols" aria-hidden="true"><span>Where</span><span className="col">Kind</span><span className="col">Account</span><span className="q">When</span><b>Amount</b></p>
      <ul ref={list}>{hits.slice(0, n).map((t) => (
        <li key={t.id} className="buy"><span>{t.name}<small>{catName(t.cat)}, {names.get(t.card)}</small></span><span className="col">{catName(t.cat)}</span><span className="col">{names.get(t.card)}</span><span className="q">{t.wait ? 'Pending' : day(t)}</span><b>{t.amount < 0 ? '+' + usd(-t.amount) : usd(t.amount)}</b></li>
      ))}</ul>
      {!hits.length && <p className="none">No purchases match.</p>}
      {hits.length > 8 && <p className="acts">
        {hits.length > n && <button className="lk" onClick={() => setN(n + 25)}>Show more</button>}
        {n > 8 && <button className="lk" onClick={() => { flushSync(() => setN(8)); list.current?.closest('section')?.scrollIntoView({ block: 'nearest' }) }}>Show less</button>}
      </p>}
      </>}
    </Pane>
  )
}

function Limit({ s }: { s: Sums }) {
  const { b: { usd, hush, T } } = useApp(), { prefs } = useStore(), { limit } = prefs, [edit, setEdit] = useState(false), left = limit ? Math.round((limit - s.free) * 100) / 100 : 0, part = limit ? s.free / limit : 0, bills = Math.round((s.month - s.free) * 100) / 100
  const day = +T.slice(8), along = day / (day + s.daysLeft - 1), ahead = limit ? Math.round((limit * along - s.free) * 100) / 100 : 0
  function save(text: string) {
    const n = parseFloat(text.replace(/[$,\s]/g, ''))
    patch({ prefs: { ...prefs, limit: n >= 1 && n <= 1e9 ? n : undefined } })
    setEdit(false)
  }
  return (
    <Pane id="limit" label="Monthly limit">
      {limit && !edit ? <>
        <p className="tot"><b>{usd(Math.abs(left))}</b>{left < 0 ? <span className="bad">over your {usd(limit)} limit</span> : `left of ${usd(limit)} this month`}</p>
        <div className="meter">
          <p aria-hidden="true"><span style={{ left: `${along * 100}%`, transform: `translateX(-${along * 100}%)` }}>Today</span></p>
          <div aria-hidden="true">{!hush && <i style={{ width: `${Math.min(1, Math.max(0, part)) * 100}%` }} />}<b style={{ left: `${along * 100}%` }} /></div>
          <p><span>{usd(s.free)} spent</span><span>{usd(limit)} limit</span></p>
        </div>
        {!hush && left >= 0 && <p className="state">{ahead >= 0 ? `${usd(ahead)} under an even pace` : `${usd(-ahead)} over an even pace`}</p>}
        <p className="q">{left > 0 ? `About ${usd(Math.floor(left / s.daysLeft))} a day for the ${s.daysLeft > 1 ? `${s.daysLeft} days` : 'day'} left.` : `${s.daysLeft} day${s.daysLeft > 1 ? 's' : ''} left this month.`}</p>
        {bills > 0 && <ul><Row name="Bills paid" sub="Not counted">{usd(bills)}</Row></ul>}
        <p className="q">Starts over on the 1st. Your bills, paychecks, transfers and card payments don’t count.</p>
        <p className="acts"><button className="lk" onClick={() => setEdit(true)}>Change limit</button></p>
      </> : (
        <form onSubmit={(e) => { e.preventDefault(); save(String(new FormData(e.currentTarget).get('limit'))) }}>
          <label>Most to spend in a month, besides bills<input name="limit" inputMode="decimal" placeholder="Empty for no limit" autoComplete="off" defaultValue={limit ?? ''} /></label>
          <div className="act"><button className="fill">Save limit</button>{edit && <button type="button" onClick={() => setEdit(false)}>Cancel</button>}</div>
        </form>
      )}
    </Pane>
  )
}
