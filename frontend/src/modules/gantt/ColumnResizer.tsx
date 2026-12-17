import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { useZoom } from '@/modules/expanded'

/** A grip on a column's right edge: drag or arrow keys to resize, double-click or Enter to reset
 * when it can. */
export function ColumnResizer({
  label,
  width,
  min,
  max,
  onWidth,
  onReset,
}: {
  label: string
  width: number
  min: number
  max: number
  onWidth: (width: number) => void
  onReset?: () => void
}) {
  const getZoom = useZoom()
  const drag = useRef<{ x: number; width: number; zoom: number } | null>(null)
  const move = (event: PointerEvent) => {
    const start = drag.current
    if (!start) return
    const next = Math.round(start.width + (event.clientX - start.x) / start.zoom)
    const clamped = Math.min(Math.max(next, min), max)
    if (clamped !== width) onWidth(clamped)
  }
  const stop = () => (drag.current = null)
  const key = (event: KeyboardEvent) => {
    const step = event.shiftKey ? 32 : 8
    const by = { ArrowLeft: -step, ArrowRight: step }[event.key]
    if (by === undefined && event.key !== 'Enter') return
    // The board's own arrows would move the Gantt.
    event.preventDefault()
    event.stopPropagation()
    if (by === undefined) onReset?.()
    else onWidth(Math.min(Math.max(width + by, min), max))
  }
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={width}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      onKeyDown={key}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        drag.current = { x: event.clientX, width, zoom: getZoom() }
      }}
      onPointerMove={move}
      onPointerUp={stop}
      onPointerCancel={stop}
      onDoubleClick={onReset}
      // A wide grip inside its own column, so the edge is easy to catch without covering the
      // next header; only the line on the edge lights up.
      className="hover:after:bg-primary/40 active:after:bg-primary focus-visible:after:bg-primary absolute inset-y-0 right-0 z-20 w-3 cursor-col-resize outline-none after:pointer-events-none after:absolute after:inset-y-0 after:right-0 after:w-1 after:translate-x-1/2"
    />
  )
}
