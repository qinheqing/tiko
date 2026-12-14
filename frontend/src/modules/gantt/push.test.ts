import { expect, test } from 'vitest'
import cases from '@/modules/gantt/push.fixtures.json'
import { pushDependents } from '@/modules/gantt/push'
import type { GanttContent } from '@/modules/gantt/schema'

// The API pushes the same way after every step (backend/app/domain/gantt_steps.py); the backend
// reads these cases too, so the two stay in step.
test.each(cases)('$name', ({ before, after, expected, pushed }) => {
  const result = pushDependents(before as GanttContent, after as GanttContent)
  expect(result.content).toEqual(expected)
  expect(result.pushed).toEqual(pushed)
})

test('a plan without links comes back as it is', () => {
  const [{ before, after }] = cases
  const plain = { ...(after as GanttContent), links: [] }
  expect(pushDependents(before as GanttContent, plain).content).toBe(plain)
})
