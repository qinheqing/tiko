import { expect, test } from 'vitest'
import type { Task } from '@/api/tasks'
import { branchFlags, flagOf, flagsText, flagStage, rowFlags, worst } from '@/modules/gantt/flags'
import type { Row } from '@/modules/gantt/rows'
import { ganttSchema } from '@/modules/gantt/schema'
import type { Stage } from '@/modules/gantt/stages'

const stage = (id: string, change: Partial<Stage> = {}): Stage => ({
  id,
  type: 't1',
  start: '2026-10-05',
  end: '2026-10-06',
  people: [],
  ...change,
})

const row = (id: string, change: Partial<Row> = {}): Row => ({
  id,
  title: id,
  start: '2026-10-05',
  end: '2026-10-09',
  ...change,
})

const none = () => undefined

test('only open stages count, by kind', () => {
  const stages = [
    stage('s1', { flag: { kind: 'blocker' } }),
    stage('s2', { flag: { kind: 'risk' }, done: true }),
    stage('s3', { flag: { kind: 'risk', reason: 'Vendor late' } }),
  ]
  expect(rowFlags(row('a', { stages }), undefined)).toEqual({ blocker: 1, risk: 1 })
})

test('a task done in its tracker closes its stages', () => {
  const done = { state: 'ok', status_category: 'done' } as Task
  const stages = [stage('s1', { flag: { kind: 'blocker' } })]
  expect(rowFlags(row('a', { key: 'DEV-1', stages }), done)).toEqual({ blocker: 0, risk: 0 })
})

test('a branch counts its leaves, not a parent’s own stages', () => {
  const rows = [
    row('p', { stages: [stage('hidden', { flag: { kind: 'blocker' } })] }),
    row('q', { parent: 'p' }),
    row('a', { parent: 'q', stages: [stage('s1', { flag: { kind: 'risk' } })] }),
    row('b', { parent: 'p', stages: [stage('s2', { flag: { kind: 'blocker' } })] }),
    row('c', { stages: [stage('s3', { flag: { kind: 'blocker' } })] }),
  ]
  const flags = branchFlags(rows, 0, none)
  expect(flags).toEqual({ blocker: 1, risk: 1 })
  expect(worst(flags)).toBe('blocker')
  expect(flagsText(flags)).toBe('1 blocker, 1 risk')
  expect(worst(branchFlags(rows, 1, none))).toBe('risk')
  expect(flagsText({ blocker: 0, risk: 3 })).toBe('3 risks')
})

test('the popover trims the reason and drops an empty one', () => {
  expect(flagOf('risk', '  late  ')).toEqual({ kind: 'risk', reason: 'late' })
  expect(flagOf('blocker', ' ')).toEqual({ kind: 'blocker' })
  expect(flagOf(null, 'x')).toBeUndefined()
})

test('the schema counts a reason in code points, as the backend does', () => {
  const content = (reason: string) => ({
    start: '2026-10-01',
    end: '2026-10-31',
    scale: 'week',
    rows: [row('a', { stages: [stage('s1', { flag: { kind: 'risk', reason } })] })],
  })
  expect(ganttSchema.safeParse(content('🙂'.repeat(200))).success).toBe(true)
  expect(ganttSchema.safeParse(content('🙂'.repeat(201))).success).toBe(false)
})

test('a stage flag is set and cleared without a leftover field', () => {
  const plain = row('a', { stages: [stage('s1'), stage('s2')] })
  const flagged = flagStage(plain, 's1', { kind: 'risk' })
  expect(flagged.stages?.[0].flag).toEqual({ kind: 'risk' })
  expect('flag' in flagStage(flagged, 's1', undefined).stages![0]).toBe(false)
})
