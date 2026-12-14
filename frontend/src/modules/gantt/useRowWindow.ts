import { useLayoutEffect, useRef, useState, type RefObject } from 'react'

/** Rows drawn above and below the view, so a fast scroll does not show blank rows. */
export const OVERSCAN = 20
// The range moves in steps of this many rows: a scroll of one row draws nothing new.
const STEP = 10

export type View = { first: number; size: number }

/** Where the scroller stands, in rows; read by the row lists alone, so a scroll redraws only them. */
export class RowView {
  private view: View | null = null
  private listeners = new Set<() => void>()
  get = () => this.view
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }
  set(next: View | null) {
    const last = this.view
    if (last === next || (last && next && last.first === next.first && last.size === next.size))
      return
    this.view = next
    for (const listener of this.listeners) listener()
  }
}

/**
 * Measures the rows an expanded Gantt shows in its scroller, in steps of STEP rows. With no
 * measured view (tests, the board) the view stays null and every row is drawn.
 */
export function useRowView(
  rowsEl: RefObject<HTMLElement | null>,
  on: boolean,
  height: number,
): RowView {
  const [view] = useState(() => new RowView())
  const rowHeight = useRef(height)
  useLayoutEffect(() => {
    rowHeight.current = height
  })
  useLayoutEffect(() => {
    const rows = rowsEl.current
    const scroller = rows?.closest<HTMLElement>('[data-expanded-scroll]')
    if (!on || !rows || !scroller) {
      view.set(null)
      return
    }
    let frame = 0
    const measure = () => {
      frame = 0
      const seen = scroller.clientHeight
      if (seen <= 0) return view.set(null)
      const above = scroller.getBoundingClientRect().top - rows.getBoundingClientRect().top
      const h = rowHeight.current
      const first = Math.max(0, Math.floor(above / h / STEP) * STEP)
      const size = Math.ceil(seen / h / STEP + 1) * STEP
      view.set({ first, size })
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
  }, [on, rowsEl, view])
  return view
}

/** The rows worth drawing: those in view plus OVERSCAN on each side, and the pinned ones. */
export function rowRange(view: View | null, count: number, pinned: number[]): [number, number] {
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
