import { expect, test, vi } from 'vitest'
import fixture from '@/modules/gantt/size.fixtures.json'
import type { GanttContent } from '@/modules/gantt/schema'
import { MAX_PLAN_BYTES, overFull, planBytes } from '@/modules/gantt/size'

const toast = vi.hoisted(() => vi.fn())
vi.mock('sonner', () => ({ toast }))

// The server counts the same way (backend/app/domain/modules/__init__.py, content_bytes).
test('a plan is counted as compact UTF-8 JSON, Cyrillic and emoji included', () => {
  expect(planBytes(fixture.content as GanttContent)).toBe(fixture.bytes)
})

test('a change past the limit is refused with a toast; one that shrinks a full plan is not', () => {
  const plan = fixture.content as GanttContent
  const big = { ...plan, rows: [{ ...plan.rows[0], title: 'x'.repeat(MAX_PLAN_BYTES) }] }
  expect(overFull(plan, big)).toBe(true)
  expect(toast).toHaveBeenCalledWith(expect.stringContaining('This plan is full: 768 KB'), {
    id: 'gantt-bytes-full',
  })
  expect(overFull(big, plan)).toBe(false)
})
