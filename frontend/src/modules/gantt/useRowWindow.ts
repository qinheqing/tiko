import { useLayoutEffect, useRef, useState, type RefObject } from 'react'

/** Rows drawn above and below the view, so a fast scroll does not show blank rows. */
export const OVERSCAN = 20
// The range moves in steps of this many rows: a scroll of one row draws nothing new.
const STEP = 10

/**
 * The rows of an expanded Gantt worth drawing: those in the scroller's view plus OVERSCAN on
 * each side, and the pinned ones wherever they are. Positions come from the row index, so rows
 * left out cost nothing and the rest keep their place. With no measured view, every row.
 */
export function useRowWindow(
  rowsEl: RefObject<HTMLElement | null>,
  on: boolean,
  count: number,
  height: number,
  pinned: number[],
): [number, number] {
  const [view, setView] = useState<{ first: number; size: number } | null>(null)
  const rowHeight = useRef(height)
  useLayoutEffect(() => {
    rowHeight.current = height
  })
  useLayoutEffect(() => {
    const rows = rowsEl.current
    const scroller = rows?.closest<HTMLElement>('[data-expanded-scroll]')
    if (!on || !rows || !scroller) {
      setView(null)
      return
    }
    let frame = 0
    const measure = () => {
      frame = 0
      const seen = scroller.clientHeight
      if (seen <= 0) return setView(null)
      const above = scroller.getBoundingClientRect().top - rows.getBoundingClientRect().top
      const h = rowHeight.current
      const first = Math.max(0, Math.floor(above / h / STEP) * STEP)
      const size = Math.ceil(seen / h / STEP + 1) * STEP
      setView((last) => (last?.first === first && last.size === size ? last : { first, size }))
    }
    const later = () => {
      if (!frame) frame = requestAnimationFrame(measure)
    }
    measure()
    scroller.addEventListener('scroll', later, { passive: true })
    const observer = new ResizeObserver(later)
    observer.observe(scroller)
    return () => {
      cancelAnimationFrame(frame)
      scroller.removeEventListener('scroll', later)
      observer.disconnect()
    }
  }, [on, rowsEl])
  if (!view) return [0, count]
  let from = Math.max(0, view.first - OVERSCAN)
  let to = Math.min(count, view.first + view.size + OVERSCAN)
  for (const index of pinned) {
    if (index < 0 || index >= count) continue
    from = Math.min(from, index)
    to = Math.max(to, index + 1)
  }
  return [from, to]
}
