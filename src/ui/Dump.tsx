import { useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { calm, useApp } from '../app'
import { LABEL } from '../logic/board'
import { nowIn } from '../logic/dates'
import { expand, parse } from '../logic/parse'
import type { Item, Kind } from '../logic/types'
import { local, newId } from '../store'

const KINDS: Kind[] = ['event', 'task', 'bill', 'note']
const split = (text: string) => text.split('\n').map((s) => s.replace(/^\s*(?:[-*•]|\[ ?\])\s+/, '').trim()).filter(Boolean).flatMap(expand)

export function Dump() {
  const { b, small, commit, show, toast } = useApp()
  const [text, setText] = useState(() => local.get('draft', ''))
  const [force, setForce] = useState<Record<number, Kind>>({})
  const box = useRef<HTMLTextAreaElement>(null)
  const lines = split(text), found = lines.map((l, i) => parse(l, b.T, b.N, force[i]))

  const write = (v: string) => {
    local.set('draft', v)
    setText(v)
    const n = split(v).length
    if (n < 2) setForce(n && force[0] ? { 0: force[0] } : {})
  }
  useLayoutEffect(() => {
    const e = box.current!
    e.style.height = 'auto'
    e.style.height = e.scrollHeight + 'px'
  }, [text, small])

  function sort() {
    if (!lines.length) return
    const { T, N } = nowIn(), ps = lines.map((l, i) => parse(l, T, N, force[i])), at = Date.now()
    const ids = ps.map((p, i) => (p.kind === 'payday' ? b.payday?.id || 'payday' : newId() + i))
    const from = box.current!.getBoundingClientRect(), first = ps[0]!
    let ok = false
    flushSync(() => {
      ok = commit(ps.map((p, i) => [ids[i]!, { ...p, at: at - i }]), ps.length > 1 ? `Sorted ${ps.length} things` : `Added: ${b.where(first).replace('Goes to notes', 'notes')}`)
      if (!ok) return // The text stays in the box.
      write('')
      if (ps.length === 1 && first.date && (first.kind === 'event' || first.time != null)) show(first.date)
    })
    if (ok && !calm()) fly(ps, ids, from, innerHeight - (small ? 100 : 0))
  }
  function clear() {
    const was = text
    write('')
    if (was.trim()) toast('Cleared', () => write(was))
  }

  const one = found.length === 1 ? found[0] : null
  return (
    <section id="dump" aria-label="Brain dump">
      <form id="form" onSubmit={(e) => { e.preventDefault(); sort() }}>
        <textarea id="box" ref={box} rows={1} aria-label="Brain dump" placeholder="What's on your mind?" enterKeyHint="done" value={text}
          onChange={(e) => write(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); sort() }
            if (e.key === 'Escape') clear()
          }} />
        <button id="go" className="fill">{lines.length > 1 ? `Sort ${lines.length}` : 'Sort it'}</button>
      </form>
      <ul id="seen" aria-live="polite" hidden={!lines.length}>
        {one && (
          <li><b>{b.where(one) + b.clash(one)}</b>
            <span className="kinds" role="group" aria-label="File it as">
              {KINDS.map((k) => <button key={k} aria-pressed={one.kind === k} onClick={() => { setForce({ 0: k }); box.current!.focus() }}>{LABEL[k]}</button>)}
            </span>
          </li>
        )}
        {!one && found.map((p, i) => (
          <li key={i}>
            <button className="cyc" aria-label={`${LABEL[p.kind]}, tap to change`} onClick={() => setForce({ ...force, [i]: KINDS[(KINDS.indexOf(p.kind) + 1) % 4]! })}>{LABEL[p.kind]}</button>
            <span>{p.name}{p.kind !== 'note' && <span className="q">, {b.where(p).replace(/^(Bill|To do) /, '').replace(/^T(oday|omorrow)/, 't$1')}</span>}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Each filed line travels from the box to where it landed. */
function fly(ps: Item[], ids: string[], from: DOMRect, floor: number) {
  ps.slice(0, 8).forEach(async (p, i) => {
    const el = [...document.querySelectorAll<HTMLElement>(`[data-ed="${ids[i]}"]`)].find((e) => {
      const r = e.getBoundingClientRect()
      return r.height && r.top > 0 && r.bottom < floor
    })
    if (!el) return
    const r = el.getBoundingClientRect(), g = document.createElement('div')
    g.className = 'fly'
    g.textContent = p.name
    document.body.append(g)
    el.style.opacity = '0'
    try {
      await g.animate([{ transform: `translate(${from.left}px,${from.top}px)` }, { transform: `translate(${r.left}px,${r.top}px) scale(.9)` }],
        { duration: 450, delay: i * 60, easing: 'cubic-bezier(.3,.7,.1,1)', fill: 'both' }).finished
    } catch { /* cancelled: still show the item */ }
    g.remove()
    el.style.opacity = ''
    el.classList.add('hit')
    setTimeout(() => el.classList.remove('hit'), 1300)
  })
}
