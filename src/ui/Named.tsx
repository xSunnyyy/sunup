import type { ReactNode } from 'react'
import { brief, parts } from '../logic/links'

/** A name with its links live. */
export const Linked = ({ name }: { name: string }) => parts(name).map((p, i) => (p.href ? <a key={i} href={p.href} title={p.href} target="_blank" rel="noreferrer">{p.text}</a> : p.text))

/** Something to open by pressing anywhere on it. A link cannot sit inside a button, so with one the button lies behind the words. */
export function Press({ id, name, className, label, onClick, children }: { id: string; name: string; className: string; label?: string; onClick: () => void; children: ReactNode }) {
  if (!parts(name).some((p) => p.href)) return <button className={className} data-ed={id} aria-label={label} onClick={onClick}>{children}</button>
  return <div className={className + ' over-link'}><button className="under" data-ed={id} aria-label={'Edit ' + (label ?? brief(name))} onClick={onClick} />{children}</div>
}
