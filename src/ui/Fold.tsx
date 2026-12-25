import { useState, type ReactNode } from 'react'
import { local } from '../store'

/** A list that remembers on this device whether it was left open. */
export function Fold({ k, title, children }: { k: string; title: string; children: ReactNode }) {
  const [open, setOpen] = useState(() => !!local.get(k, 0))
  return (
    <details open={open} onToggle={(e) => { setOpen(e.currentTarget.open); local.set(k, e.currentTarget.open ? 1 : 0) }}>
      <summary>{title}</summary>
      <ul>{children}</ul>
    </details>
  )
}
