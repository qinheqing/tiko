import { goTo, setElement } from '@/lib/navigation'

/** Where an address of this tiko leads: a board or its public page, and one element there. */
export type BoardLink = { board?: string; token?: string; element?: string; href: string }

const PUBLIC = /^\/p\/([^/]+)\/?$/

/** Reads an address of this same tiko that names a board; null for anything else. */
export function parseBoardLink(text: string): BoardLink | null {
  let url: URL
  try {
    url = new URL(text.trim())
  } catch {
    return null
  }
  if (url.origin !== window.location.origin) return null
  const element = url.searchParams.get('element') ?? undefined
  const token = PUBLIC.exec(url.pathname)?.[1]
  if (token) return { token, element, href: url.href }
  const board = url.searchParams.get('board') ?? undefined
  return url.pathname === '/' && board ? { board, element, href: url.href } : null
}

/** Whether the link leads to the board that is open now. */
export function isHere(link: BoardLink) {
  const here = parseBoardLink(window.location.href)
  return here !== null && here.board === link.board && here.token === link.token
}

/** Follows a link inside tiko: on the open board it moves there, another board opens in place. */
export function followBoardLink(link: BoardLink) {
  if (isHere(link)) {
    if (link.element) setElement(link.element)
  } else if (link.board && parseBoardLink(window.location.href)?.token === undefined) {
    goTo(link.board, { element: link.element })
  } else {
    // A public page is an app of its own, so it is loaded anew, as is the way out of one.
    window.location.assign(link.href)
  }
}

export type TextPart = { text: string; href?: string }

const ADDRESS = /https?:\/\/[^\s<>"]+/gi
const count = (text: string, sign: string) => text.split(sign).length - 1

/** A sentence's own full stop or bracket right after an address is not a part of it. */
function trimAddress(address: string) {
  let end = address
  for (;;) {
    const last = end.at(-1) ?? ''
    const extra =
      /[.,;:!?'*]/.test(last) ||
      (last === ')' && count(end, ')') > count(end, '(')) ||
      (last === ']' && count(end, ']') > count(end, '['))
    if (!extra) return end
    end = end.slice(0, -1)
  }
}

/** The text cut into plain parts and web addresses, in order. */
export function textParts(text: string): TextPart[] {
  const parts: TextPart[] = []
  let from = 0
  for (const match of text.matchAll(ADDRESS)) {
    const address = trimAddress(match[0])
    if (!URL.canParse(address)) continue
    if (match.index > from) parts.push({ text: text.slice(from, match.index) })
    parts.push({ text: address, href: address })
    from = match.index + address.length
  }
  if (from < text.length) parts.push({ text: text.slice(from) })
  return parts
}

// Under the width of a new text element, so there is room beside a lone link to edit it.
const SHOWN = 32

/** An address as people say it: the site and the end of the path, or what it opens in tiko. */
export function shortAddress(href: string): string {
  const own = parseBoardLink(href)
  if (own) return own.element ? 'Link to an element' : 'Link to a board'
  const url = new URL(href)
  const host = url.host.replace(/^www\./, '')
  const rest = decoded(url.pathname + url.search + url.hash).replace(/\/$/, '')
  if (host.length + rest.length <= SHOWN) return host + rest
  const last = decoded(url.pathname).split('/').filter(Boolean).at(-1)
  if (!last) return `${cut(host, SHOWN - 2)}/…`
  const site = cut(host, SHOWN - 12)
  return `${site}/…/${cut(last, SHOWN - site.length - 3)}`
}

const cut = (text: string, most: number) =>
  text.length > most ? `${text.slice(0, most - 1)}…` : text

function decoded(text: string) {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}
