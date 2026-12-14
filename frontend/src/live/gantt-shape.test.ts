import { expect, test } from 'vitest'
import cases from '@/live/gantt-shape.fixtures.json'
import { joinGantt, splitGantt, type GanttParts, type RowEntry } from '@/live/gantt-shape'

// The server splits and joins the same way (backend/app/domain/gantt_shape.py).
test.each(cases.join)('join: $name', ({ parts, content }) => {
  expect(joinGantt(parts as unknown as GanttParts)).toEqual(content)
})

test.each(cases.split)('split: $name', ({ content, before, parts }) => {
  const { renumbered: _, ...got } = splitGantt(content, before as Record<string, RowEntry>)
  expect(got).toEqual(parts)
})

test('a split plan joins back to the same content', () => {
  const [{ content }] = cases.join
  expect(joinGantt(splitGantt(content))).toEqual(content)
})
