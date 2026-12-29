const LINK = /https?:\/\/[^\s<>"“”]+/gi

export type Part = { text: string; href?: string }

/** A ticket's number when the address ends in one, and otherwise the site it is on. */
function label(url: string) {
  try {
    const u = new URL(url)
    return /\/([A-Z][A-Z0-9]*-\d+)\/?$/.exec(u.pathname)?.[1] ?? u.hostname.replace(/^www\./, '')
  } catch { return url }
}

/** Cuts a name into plain text and links. Only https addresses are links. */
export function parts(name: string): Part[] {
  const out: Part[] = []
  let from = 0
  for (const m of name.matchAll(LINK)) {
    let url = m[0].replace(/[.,;:!?'’]+$/, '')
    if (url.endsWith(')') && !url.includes('(')) url = url.slice(0, -1)
    const text = label(url)
    if (!/^https:/i.test(url) || text === url) continue
    if (m.index > from) out.push({ text: name.slice(from, m.index) })
    out.push({ text, href: url })
    from = m.index + url.length
  }
  if (from < name.length || !out.length) out.push({ text: name.slice(from) })
  return out
}
/** The same words with each address cut down to its label. */
export const brief = (name: string) => parts(name).map((p) => p.text).join('')

/** Swaps each address for one private character, so that the numbers and words in it are not read as dates, times or bills. */
export function hide(line: string): [string, (s: string) => string] {
  const urls: string[] = []
  return [
    line.replace(LINK, (u) => (urls.length < 256 ? String.fromCharCode(0xe000 + urls.push(u) - 1) : u)),
    (s) => s.replace(/[\ue000-\ue0ff]/g, (c) => urls[c.charCodeAt(0) - 0xe000] ?? c),
  ]
}
export const hidden = (s: string) => /[\ue000-\ue0ff]/.test(s)
