import { useMemo, useSyncExternalStore, type ReactNode } from 'react'
import { rowSpans, type RowView } from '@/modules/gantt/useRowWindow'

type Props<T> = {
  view: RowView
  items: T[]
  /** Indices drawn wherever they are: a pressed row, a focused field. */
  pinned: number[]
  height: number
  keyOf: (item: T) => string
  /** A keyed element for one row. */
  render: (item: T) => ReactNode
}

/**
 * The rows of a list in view, with spacers for the rest. A row drawn once keeps its element
 * until the list itself changes, so a scroll step renders only the rows it brings in.
 */
export function Windowed<T>({ view, items, pinned, height, keyOf, render }: Props<T>) {
  const seen = useSyncExternalStore(view.subscribe, view.get)
  // A new render function means the Gantt drew again: every row may have changed.
  const draw = useMemo(() => {
    const made = new Map<string, ReactNode>()
    return (item: T) => {
      const key = keyOf(item)
      let element = made.get(key)
      if (element === undefined) {
        element = render(item)
        made.set(key, element)
      }
      return element
    }
  }, [items, render, keyOf])
  const out: ReactNode[] = []
  let at = 0
  for (const [from, to] of rowSpans(seen, items.length, pinned)) {
    if (from > at)
      out.push(<div key={`gap-${at}`} aria-hidden style={{ height: (from - at) * height }} />)
    out.push(...items.slice(from, to).map(draw))
    at = to
  }
  if (at < items.length)
    out.push(<div key={`gap-${at}`} aria-hidden style={{ height: (items.length - at) * height }} />)
  return <>{out}</>
}
