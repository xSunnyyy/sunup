import { useEffect, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { useApp, useMedia } from '../app'
import { connectBank, dropBank, syncCards, useMine, when } from '../cards'
import { clock, fmt } from '../logic/dates'
import { catName, spend, type Card, type Span, type Tx } from '../logic/spend'
import { newId, patch, useStore } from '../store'
import { Money } from './Money'

type Sums = ReturnType<typeof spend>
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
  const { b } = useApp(), { cards, banks } = useStore(), mine = useMine(), has = Object.keys(banks).length > 0, [cat, setCat] = useState(''), [since, setSince] = useState<Span | ''>('')
  useEffect(() => { void syncCards() }, [b.N, has, mine])
  const s = spend(Object.values(cards), b.T, b.money.last, b.money.counted, b.money.month), full = s.cards.length > 0
  return (
    <main id="tab-budget" className={full ? 'full' : undefined}>
      <Money spent={full ? s.besides : null} bank={s.credit < s.cards.length ? { cash: s.cash, cards: s.toPay } : null} />
      {full && <><div className="stack wide"><Pulse s={s} /><Months s={s} /></div><Cats s={s} cat={cat} pick={(c, span) => { setCat(c); setSince(c && span) }} /></>}
      <div className="stack"><Goals />{full && <Limit s={s} />}</div>
      {(has || mine) && <Cards s={s} mine={mine} />}
      {full && <Recent s={s} cat={cat} setCat={setCat} since={since} setSince={setSince} />}
    </main>
  )
}

function Pulse({ s }: { s: Sums }) {
  const { b: { usd, T, payday } } = useApp(), c = s.change
  return (
    <Pane id="pulse" label={fmt(T, { month: 'long' })}>
      <p className="tot inset"><b>{usd(s.month)}</b>spent{c != null && <>, {c ? `${Math.abs(c)}% ${c > 0 ? 'more' : 'less'} than` : 'the same as'} this time last month</>}</p>
      <ul>
        <Row name={payday ? 'Since payday' : 'Last two weeks'} sub="Spent">{usd(s.pay)}</Row>
        {s.top && <Row name="Biggest purchase" sub={s.top.name}>{usd(s.top.amount)}</Row>}
        {s.credit > 0 && <Row name="Owed on cards" sub={`${s.credit} card${s.credit > 1 ? 's' : ''}`}>{usd(s.owed)}</Row>}
        {s.credit < s.cards.length && <Row name="In checking" sub={`${s.cards.length - s.credit} account${s.cards.length - s.credit > 1 ? 's' : ''}`}>{usd(s.cash)}</Row>}
      </ul>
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
  const { b: { usd, payday } } = useApp(), [span, setSpan] = useState<Span>('month')
  const all = s.cats(span), rows = all.length > 6 ? all.slice(0, 5) : all, rest = all.slice(rows.length), total = all.reduce((n, c) => n + c.sum, 0)
  const parts = [...rows, ...(rest.length ? [{ cat: null, sum: rest.reduce((n, c) => n + c.sum, 0), part: rest.reduce((n, c) => n + c.part, 0) }] : [])]
  let at = 0
  return (
    <Pane id="cats" label="Where it goes">
      <Pick label="Time" of={payday ? SPANS : SPANS.slice(1)} on={span} set={(k) => { setSpan(k); if (cat) pick(cat, k) }} />
      {all.length ? <>
        <div className="ring inset">
          <svg viewBox="0 0 42 42" aria-hidden="true">{parts.map((p, i) => { const el = <circle key={i} className={'c' + i} cx="21" cy="21" r="17" pathLength="100" strokeDasharray={`${Math.max(0.5, p.part * 100 - (parts.length > 1 ? 1.2 : 0))} 100`} strokeDashoffset={-at} />; at += p.part * 100; return el })}</svg>
          <p className="tot"><b>{usd(Math.round(total * 100) / 100)}</b>Most of it: {catName(all[0]!.cat).toLowerCase()}, {Math.round(all[0]!.part * 100)}%</p>
        </div>
        <ul>{parts.map((p, i) => {
          const inside = <><i className={'c' + i} /><span>{p.cat == null ? 'Everything else' : catName(p.cat)}</span><b>{usd(Math.round(p.sum * 100) / 100)}</b><small>{Math.round(p.part * 100)}%</small></>
          return <li key={i}>{p.cat == null ? <div className="cat">{inside}</div> : <button className="cat" aria-pressed={cat === p.cat} title="Show these purchases" onClick={() => pick(cat === p.cat ? '' : p.cat!, span)}>{inside}</button>}</li>
        })}</ul>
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
  const { b: { usd, rel, hush, T }, toast, commit } = useApp(), { cards, banks, items } = useStore(), touch = useMedia('(pointer:coarse)')
  const [pick, setPick] = useState(''), [busy, setBusy] = useState(false), [bad, setBad] = useState(''), [sure, setSure] = useState(false)
  const card = s.cards.find((c) => c.id === pick) ?? s.cards[0], bankOf = (c: Card) => Object.keys(cards).find((id) => cards[id]!.cards.includes(c))
  const bank = card && bankOf(card), name = bank ? banks[bank]?.name : '', at = Math.max(0, ...Object.values(cards).map((f) => f.at)), t = at ? when(at) : null
  const run = async (f: () => Promise<string>) => { setBusy(true); setBad(''); setBad(await f()); setBusy(false) }
  const troubled = Object.entries(banks).map(([id, k]) => ({ id, name: k.name, bad: cards[id]?.bad, new: !cards[id] })).filter((k) => k.bad || k.new)
  const billed = card && Object.values(items).some((v) => v.kind === 'bill' && v.name === card.name && (v.repeat || v.date === card.due))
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
        <div className="face dark"><span>{name}</span><b>{card.name}</b><p className="tot"><b>{usd(card.cash ?? card.owed)}</b>{card.cash != null ? 'in the account' : 'owed'}{card.limit ? ` of a ${usd(card.limit)} limit` : ''}</p>
          {!!card.limit && !hush && <span className="track" aria-hidden="true"><i style={{ width: `${Math.min(100, Math.max(0, (card.owed / card.limit) * 100))}%` }} /></span>}</div>
        {s.cards.length > 1 && <ul className="picks">{s.cards.map((c) => <li key={c.id}><button aria-pressed={c === card} onClick={() => { setPick(c.id); setSure(false) }}><span>{c.name}{c.cash != null && <small>Checking</small>}</span><b>{usd(c.cash ?? c.owed)}</b></button></li>)}</ul>}
        {card.due && <ul><Row name={card.late ? <span className="bad">Payment overdue</span> : 'Payment due'} sub={card.least != null && `At least ${usd(card.least)}`}>{rel(card.due)}</Row>{card.bill != null && <Row name="Last statement">{usd(card.bill)}</Row>}</ul>}
        <p className="acts">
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

function Recent({ s, cat, setCat, since, setSince }: { s: Sums; cat: string; setCat: (c: string) => void; since: Span | ''; setSince: (k: Span | '') => void }) {
  const { b: { usd, rel, payday } } = useApp(), [q, setQ] = useState(''), [card, setCard] = useState(''), [n, setN] = useState(8), list = useRef<HTMLUListElement>(null)
  const names = new Map(s.cards.map((c) => [c.id, c.name])), words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const hits = s.tx.filter((t) => (!card || t.card === card) && (!cat || t.cat === cat) && (!since || t.on >= s.starts[since]) && words.every((w) => t.name.toLowerCase().includes(w)))
  const kinds = [...new Set(s.tx.map((t) => t.cat))].sort((a, b) => catName(a).localeCompare(catName(b)))
  const day = (t: Tx) => { const r = rel(t.on); return r === 'today' || r === 'yesterday' ? r[0]!.toUpperCase() + r.slice(1) : fmt(t.on, { month: 'short', day: 'numeric' }) }
  return (
    <Pane id="recent" label="Recent purchases">
      <div className="sift">
        <input type="search" aria-label="Search purchases" placeholder="Search" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label="Kind" value={cat} onChange={(e) => setCat(e.target.value)}><option value="">Every kind</option>{kinds.filter(Boolean).map((k) => <option key={k} value={k}>{catName(k)}</option>)}</select>
        <select aria-label="Time" value={since} onChange={(e) => setSince(e.target.value as Span | '')}><option value="">Any time</option>{(payday ? SPANS : SPANS.slice(1)).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
        {s.cards.length > 1 && <select aria-label="Account" value={card} onChange={(e) => setCard(e.target.value)}><option value="">Every account</option>{s.cards.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}
      </div>
      <ul ref={list}>{hits.slice(0, n).map((t) => (
        <li key={t.id} className="buy"><span>{t.name}<small>{catName(t.cat)}, {names.get(t.card)}</small></span><span className="q">{t.wait ? 'Pending' : day(t)}</span><b>{t.amount < 0 ? '+' + usd(-t.amount) : usd(t.amount)}</b></li>
      ))}</ul>
      {!hits.length && <p className="none">No purchases match.</p>}
      {hits.length > 8 && <p className="acts">
        {hits.length > n && <button className="lk" onClick={() => setN(n + 25)}>Show more</button>}
        {n > 8 && <button className="lk" onClick={() => { flushSync(() => setN(8)); list.current?.closest('section')?.scrollIntoView({ block: 'nearest' }) }}>Show less</button>}
      </p>}
    </Pane>
  )
}

function Limit({ s }: { s: Sums }) {
  const { b: { usd, hush, T } } = useApp(), { prefs } = useStore(), { limit } = prefs, [edit, setEdit] = useState(false), left = limit ? Math.round((limit - s.free) * 100) / 100 : 0, part = limit ? s.free / limit : 0, bills = Math.round((s.month - s.free) * 100) / 100
  function save(text: string) {
    const n = parseFloat(text.replace(/[$,\s]/g, ''))
    patch({ prefs: { ...prefs, limit: n >= 1 && n <= 1e9 ? n : undefined } })
    setEdit(false)
  }
  return (
    <Pane id="limit" label="Monthly limit">
      {limit && !edit ? <>
        <p className="tot"><b>{usd(Math.abs(left))}</b>{left < 0 ? <span className="bad">over your {usd(limit)} limit</span> : `left of ${usd(limit)} this month`}</p>
        <div className="steps inset" aria-hidden="true">{Array.from({ length: 20 }, (_, i) => <i key={i} className={!hush && i < Math.ceil(part * 20) ? 'on' : undefined} />)}</div>
        <p className="q">{left > 0 ? `About ${usd(Math.floor(left / s.daysLeft))} a day for the ${s.daysLeft > 1 ? `${s.daysLeft} days` : 'day'} left.` : `${s.daysLeft} day${s.daysLeft > 1 ? 's' : ''} left this month.`}</p>
        <ul>
          <Row name={`Spent since ${fmt(T.slice(0, 8) + '01', { month: 'long', day: 'numeric' })}`} sub="On every connected account">{usd(s.free)}</Row>
          {bills > 0 && <Row name="Bills paid" sub="Not counted">{usd(bills)}</Row>}
        </ul>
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
