import { describe, expect, it } from 'vitest'
import type { Person } from '@/api/planning'
import type { Task } from '@/api/tasks'
import {
  activeFilters,
  filterOptions,
  MAX_FILTER_VALUES,
  parts,
  sameFilters,
  shownRows,
  toggleFilter,
} from '@/modules/gantt/filters'
import type { Row } from '@/modules/gantt/rows'
import { parseDay } from '@/modules/gantt/timeline'
import type { GanttContent } from '@/modules/gantt/schema'
import type { PlanningState } from '@/planning/context'

const person = (id: string, name: string, teams: string[]): Person => ({
  id,
  name,
  teams,
  source: 'manual',
  archived: false,
  off: [],
})
const stage = (people: string[]) => ({
  id: `s-${people.join('-')}`,
  type: 't1',
  start: '2026-10-05',
  end: '2026-10-09',
  people,
})
const row = (id: string, extra: Partial<Row> = {}): Row => ({
  id,
  title: id,
  start: '2026-10-05',
  end: '2026-10-09',
  ...extra,
})

const planning: PlanningState = {
  enabled: true,
  types: [],
  people: [person('mia', 'Mia', ['Web']), person('ivan', 'Ivan', ['Core'])],
  fields: [],
  views: [],
  daysOff: [],
}
// The scenario of the spec: Quarter Q4 and Team Web keep "Partner onboarding" for Mia's stage.
const rows = [
  row('redesign', { values: { f7: 'Q4', team: 'Web' } }),
  row('checkout', { parent: 'redesign' }),
  row('payment', { parent: 'redesign', values: { f7: 'Q1' } }),
  row('partner', { values: { f7: 'Q4, Q1', team: 'Core' }, stages: [stage(['mia'])] }),
  row('backup', { values: { f7: 'Q4', team: 'Core' }, stages: [stage(['ivan'])] }),
]
const gantt = (filters?: GanttContent['filters'], extra: Partial<GanttContent> = {}) =>
  ({
    start: '2026-10-01',
    end: '2026-12-31',
    scale: 'week',
    labelWidth: 160,
    rows,
    milestones: [],
    links: [],
    ...(filters && { filters }),
    ...extra,
  }) as GanttContent
const ids = (content: GanttContent, state = planning) =>
  shownRows(content, state).map(({ row }) => row.id)

describe('shownRows', () => {
  it('shows every row without filters or with Planning off', () => {
    expect(ids(gantt())).toHaveLength(5)
    expect(ids(gantt({ f7: ['Q1'] }), { ...planning, enabled: false })).toHaveLength(5)
  })

  it('matches inherited values and keeps the parents of a match', () => {
    expect(ids(gantt({ f7: ['Q4'] }))).toEqual(['redesign', 'checkout', 'partner', 'backup'])
  })

  it('matches each part of a comma-separated value', () => {
    expect(ids(gantt({ f7: ['Q1'] }))).toEqual(['redesign', 'payment', 'partner'])
  })

  it('values of one field match any, different fields must all match', () => {
    expect(ids(gantt({ team: ['Web', 'Core'] }))).toHaveLength(5)
    expect(ids(gantt({ f7: ['Q4'], team: ['Web'] }))).toEqual(['redesign', 'checkout', 'partner'])
  })

  it('a team takes part through a person of that team on a stage', () => {
    expect(ids(gantt({ team: ['Web'] }))).toEqual(['redesign', 'checkout', 'payment', 'partner'])
  })

  it('filters by person on a stage', () => {
    expect(ids(gantt({ person: ['ivan'] }))).toEqual(['backup'])
  })

  it('keeps a collapsed parent of a match closed', () => {
    const closed = rows.map((r) => (r.id === 'redesign' ? { ...r, collapsed: true } : r))
    expect(ids(gantt({ f7: ['Q1'] }, { rows: closed }))).toEqual(['redesign', 'partner'])
  })

  it('matches a parent by its own value when no child does', () => {
    const owned = [
      row('hyp', { values: { team: 'Legal' } }),
      row('epic-a', { parent: 'hyp', values: { team: 'Mobile' } }),
      row('epic-b', { parent: 'hyp', values: { team: 'Mobile' } }),
    ]
    expect(ids(gantt({ team: ['Legal'] }, { rows: owned }))).toEqual(['hyp'])
  })

  it('shows nothing when nothing matches', () => {
    expect(ids(gantt({ f7: ['Q3'] }))).toEqual([])
  })
})

describe('filter editing', () => {
  it('toggles values and drops an emptied filter', () => {
    const one = toggleFilter(gantt(), 'f7', 'Q4')
    expect(one.filters).toEqual({ f7: ['Q4'] })
    const two = toggleFilter(one, 'f7', 'Q1')
    expect(two.filters).toEqual({ f7: ['Q4', 'Q1'] })
    expect(toggleFilter(toggleFilter(two, 'f7', 'Q4'), 'f7', 'Q1')).not.toHaveProperty('filters')
  })

  it('stops at the value limit', () => {
    let content = gantt()
    for (let i = 0; i <= MAX_FILTER_VALUES; i++) content = toggleFilter(content, 'f7', `v${i}`)
    expect(content.filters?.f7).toHaveLength(MAX_FILTER_VALUES)
  })

  it('compares filter sets in any order', () => {
    expect(sameFilters({ a: ['1', '2'], b: ['x'] }, { b: ['x'], a: ['2', '1'] })).toBe(true)
    expect(sameFilters({ a: ['1'] }, { a: ['1'], b: ['x'] })).toBe(false)
    expect(sameFilters({}, {})).toBe(true)
  })

  it('is off with Planning off or no filters', () => {
    expect(activeFilters(gantt({ f7: ['Q4'] }), false)).toBeNull()
    expect(activeFilters(gantt(), true)).toBeNull()
  })
})

describe('filterOptions', () => {
  it('lists the parts typed in this Gantt', () => {
    expect(filterOptions(gantt(), planning, 'f7').map((o) => o.value)).toEqual(['Q1', 'Q4'])
  })

  it('adds the teams of people to Team', () => {
    const teams = filterOptions(gantt(), planning, 'team').map((o) => o.value)
    expect(teams).toEqual(['Core', 'Web'])
  })

  it('lists people with a stage here, by name', () => {
    expect(filterOptions(gantt(), planning, 'person')).toEqual([
      { value: 'ivan', label: 'Ivan' },
      { value: 'mia', label: 'Mia' },
    ])
  })

  it('keeps a chosen value even when no row has it any more', () => {
    expect(filterOptions(gantt({ f7: ['Q3'] }), planning, 'f7').map((o) => o.value)).toContain('Q3')
  })
})

it('shows a row without a team under a row whose team comes from its people', () => {
  const plan = gantt(
    { team: ['Web'] },
    {
      rows: [row('goal', { stages: [stage(['mia'])] }), row('epic', { parent: 'goal' })],
    },
  )
  expect(shownRows(plan, planning).map(({ row }) => row.id)).toEqual(['goal', 'epic'])
})

it('splits a value into trimmed parts', () => {
  expect(parts(' Q4 ,Q1,, ')).toEqual(['Q4', 'Q1'])
})

describe('filters on a tracker column', () => {
  const owner = {
    id: 'own',
    name: 'Owner',
    archived: false,
    type: 'user',
    options: [],
    kind: 'tracker' as const,
    source: 'jira',
    tracker_field: 'customfield_1',
  }
  const withField: PlanningState = { ...planning, fields: [owner] }
  const plan = {
    ...gantt({ own: ['Doe, John'] }),
    rows: [row('a', { key: 'DEV-1' }), row('b', { key: 'DEV-2' }), row('c')],
  }
  const values: Record<string, string[]> = { 'DEV-1': ['Doe, John'], 'DEV-2': ['Ann Lee'] }
  const taskOf = (r: Row) =>
    r.key
      ? ({ state: 'ok', fields: { customfield_1: values[r.key] } } as unknown as Task)
      : undefined

  it('matches each value whole, a comma inside included', () => {
    expect(shownRows(plan, withField, taskOf).map(({ row }) => row.id)).toEqual(['a'])
    expect(filterOptions(plan, withField, 'own', taskOf).map((o) => o.value)).toEqual([
      'Ann Lee',
      'Doe, John',
    ])
  })

  it('shows a child that leaves the field blank under a match, not one with another value', () => {
    const nested = {
      ...plan,
      rows: [
        row('a', { key: 'DEV-1' }),
        row('a1', { parent: 'a' }),
        row('a2', { key: 'DEV-2', parent: 'a' }),
        row('a11', { parent: 'a1' }),
        row('c'),
      ],
    }
    expect(shownRows(nested, withField, taskOf).map(({ row }) => row.id)).toEqual([
      'a',
      'a1',
      'a11',
    ])
  })

  it('hides a blank row under a row with another value, even below a match', () => {
    const chain = {
      ...plan,
      rows: [
        row('a', { key: 'DEV-1' }),
        row('b', { key: 'DEV-2', parent: 'a' }),
        row('c', { parent: 'b' }),
      ],
    }
    expect(shownRows(chain, withField, taskOf).map(({ row }) => row.id)).toEqual(['a'])
  })

  it('lets every row through without the tasks at hand', () => {
    expect(shownRows(plan, withField)).toHaveLength(3)
  })
})

describe('plan status', () => {
  const now = parseDay('2026-10-20')
  const flagged = (kind: 'risk' | 'blocker', extra = {}) => ({
    id: `s-${kind}`,
    type: 't1',
    start: '2026-10-21',
    end: '2026-10-30',
    people: [],
    flag: { kind },
    ...extra,
  })
  // Hypothesis → epic → stories, as a team plans: only leaves match, parents show above.
  const tree = [
    row('hyp', { values: { team: 'Web' } }),
    row('epic', { parent: 'hyp' }),
    row('blocked', {
      parent: 'epic',
      start: '2026-10-21',
      end: '2026-10-30',
      stages: [flagged('blocker')],
    }),
    row('risky', {
      parent: 'epic',
      start: '2026-10-21',
      end: '2026-10-30',
      stages: [flagged('risk')],
    }),
    row('late', { parent: 'epic', start: '2026-10-05', end: '2026-10-19' }),
    row('today', { parent: 'epic', start: '2026-10-05', end: '2026-10-20' }),
    row('shipped', { parent: 'epic', done: true, start: '2026-10-05', end: '2026-10-09' }),
    row('closed', {
      parent: 'epic',
      start: '2026-10-21',
      end: '2026-10-30',
      stages: [flagged('blocker', { done: true })],
    }),
  ]
  const none = () => undefined
  const ids = (filters: GanttContent['filters']) =>
    shownRows(gantt(filters, { rows: tree }), planning, none, now).map(({ row }) => row.id)

  it('picks leaves by their open flags and shows their parents', () => {
    expect(ids({ status: ['blocker'] })).toEqual(['hyp', 'epic', 'blocked'])
    expect(ids({ status: ['blocker', 'risk'] })).toEqual(['hyp', 'epic', 'blocked', 'risky'])
  })

  it('overdue is a leaf not done that ended before today', () => {
    expect(ids({ status: ['overdue'] })).toEqual(['hyp', 'epic', 'late'])
  })

  it('done and not done follow the done marks', () => {
    expect(ids({ status: ['done'] })).toEqual(['hyp', 'epic', 'shipped', 'closed'])
    expect(ids({ status: ['not_done'] })).toEqual([
      'hyp',
      'epic',
      'blocked',
      'risky',
      'late',
      'today',
    ])
  })

  it('combines with other filters, a blank row under a match included', () => {
    expect(ids({ team: ['Web'], status: ['blocker'] })).toEqual(['hyp', 'epic', 'blocked'])
    expect(ids({ team: ['Core'], status: ['blocker'] })).toEqual([])
  })

  it('never calls a guessed end overdue', () => {
    const task = { state: 'ok', status_category: 'new', start: '2026-10-01' } as Task
    const following = [
      row('t', { key: 'DEV-1', follow: true, start: '2026-10-01', end: '2026-10-07' }),
    ]
    const shown = shownRows(
      gantt({ status: ['overdue'] }, { rows: following }),
      planning,
      () => task,
      now,
    )
    expect(shown).toEqual([])
  })

  it('counts task rows as not done without the tasks at hand, and ignores unknown values', () => {
    const tasks = [row('t', { key: 'DEV-1', start: '2026-10-01', end: '2026-10-07' })]
    const shown = (status: string[]) =>
      shownRows(gantt({ status }, { rows: tasks }), planning, undefined, now)
    expect(shown(['done'])).toHaveLength(0)
    expect(shown(['not_done'])).toHaveLength(1)
    expect(ids({ status: ['someday'] })).toHaveLength(tree.length)
  })

  it('a task without dates in its tracker is never overdue by the end tiko gave it', () => {
    const task = { state: 'ok', status_category: 'new' } as Task
    const undated = [
      row('t', { key: 'DEV-2', follow: true, start: '2026-10-01', end: '2026-10-07' }),
    ]
    const plan = gantt({ status: ['overdue'] }, { rows: undated })
    expect(shownRows(plan, planning, () => task, now)).toEqual([])
    expect(shownRows(plan, planning, none, now)).toEqual([])
  })

  it('an open stage past today makes a leaf overdue; a done one does not', () => {
    const stage = (id: string, start: string, end: string, done?: boolean) => ({
      id,
      type: 't1',
      start,
      end,
      people: [],
      ...(done && { done }),
    })
    const plan = [
      row('open', {
        start: '2026-10-05',
        end: '2026-10-30',
        stages: [stage('a', '2026-10-05', '2026-10-09'), stage('b', '2026-10-21', '2026-10-30')],
      }),
      row('ticked', {
        start: '2026-10-05',
        end: '2026-10-30',
        stages: [
          stage('c', '2026-10-05', '2026-10-09', true),
          stage('d', '2026-10-21', '2026-10-30'),
        ],
      }),
    ]
    const shown = shownRows(gantt({ status: ['overdue'] }, { rows: plan }), planning, none, now)
    expect(shown.map(({ row }) => row.id)).toEqual(['open'])
  })

  it('offers the five statuses', () => {
    expect(filterOptions(gantt(), planning, 'status').map((o) => o.label)).toEqual([
      'Blocker',
      'Risk',
      'Overdue',
      'Done',
      'Not done',
    ])
  })
})
