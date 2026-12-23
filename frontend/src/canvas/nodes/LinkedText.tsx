import { memo, useRef, type MouseEvent, type PointerEvent } from 'react'
import { followBoardLink, parseBoardLink, shortAddress, textParts } from '@/lib/board-links'

// A press that moves further than this drags the element, and the link stays closed.
const CLICK_SLOP = 4

function TextLink({ href }: { href: string }) {
  const pressed = useRef<{ x: number; y: number } | null>(null)
  const onClick = (event: MouseEvent) => {
    const from = pressed.current
    const dragged =
      from !== null && Math.hypot(event.clientX - from.x, event.clientY - from.y) > CLICK_SLOP
    // Shift adds the element to the selection, as anywhere on it.
    if (dragged || event.shiftKey) return event.preventDefault()
    event.stopPropagation()
    const own = parseBoardLink(href)
    if (!own || event.metaKey || event.ctrlKey || event.altKey) return
    event.preventDefault()
    followBoardLink(own)
  }
  return (
    <a
      href={href}
      title={href}
      target="_blank"
      rel="noopener noreferrer"
      draggable={false}
      className="cursor-pointer text-[var(--link,var(--primary))] underline decoration-1 underline-offset-2 hover:decoration-2"
      onPointerDown={(event: PointerEvent) => {
        pressed.current = { x: event.clientX, y: event.clientY }
      }}
      onClick={onClick}
      // Two quick clicks open the link; they do not start editing under the new tab.
      onDoubleClick={(event) => event.stopPropagation()}
    >
      {shortAddress(href)}
    </a>
  )
}

/** Text with its web addresses as short links; what is stored stays the text as typed. */
export const LinkedText = memo(function LinkedText({ text }: { text: string }) {
  // Most elements hold no address: they stay one text node.
  if (!/https?:\/\//i.test(text)) return text
  return textParts(text).map((part, at) =>
    part.href ? <TextLink key={at} href={part.href} /> : part.text,
  )
})
