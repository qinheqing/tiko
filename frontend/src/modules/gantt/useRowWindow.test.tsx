import { renderHook } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, expect, test } from 'vitest'
import { rowSpans, useRowView } from '@/modules/gantt/useRowWindow'

const ROW = 34

/** A scroller of the given height, scrolled so the rows start `scrolled` px above its top. */
function stage(seen: number, scrolled: number) {
  const scroller = document.createElement('div')
  scroller.setAttribute('data-expanded-scroll', '')
  const rows = document.createElement('div')
  scroller.append(rows)
  document.body.append(scroller)
  Object.defineProperty(scroller, 'clientHeight', { value: seen })
  scroller.getBoundingClientRect = () => ({ top: 100 }) as DOMRect
  rows.getBoundingClientRect = () => ({ top: 100 - scrolled }) as DOMRect
  return rows
}

afterEach(() => document.body.replaceChildren())

const run = (rows: HTMLElement, pinned: number[] = [], on = true) =>
  rowSpans(renderHook(() => useRowView(useRef(rows), on, ROW)).result.current.get(), 1000, pinned)

test('draws the rows in view and twenty on each side, in steps of ten', () => {
  // 9000px down is row 264; the view holds 20 rows, measured in steps of 10.
  expect(run(stage(680, 9000))).toEqual([[240, 310]])
})

test('keeps a pinned row drawn wherever it is, without the rows between', () => {
  expect(run(stage(680, 9000), [5])).toEqual([
    [5, 6],
    [240, 310],
  ])
  expect(run(stage(680, 9000), [900, 250])).toEqual([
    [240, 310],
    [900, 901],
  ])
})

test('draws every row with no measured view or on the board', () => {
  expect(run(stage(0, 9000))).toEqual([[0, 1000]])
  expect(run(stage(680, 9000), [], false)).toEqual([[0, 1000]])
})
