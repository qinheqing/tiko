import { beforeEach, describe, expect, it } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import type { Row } from '@/modules/gantt/rows'
import { nextSort, sortTree, useSort, writeSort, type SortValue } from '@/modules/gantt/sort'

const row = (id: string, values: Record<string, string> = {}, parent?: string): Row => ({
  id,
  title: id,
  start: '2026-10-05',
  end: '2026-10-09',
  ...(parent ? { parent } : {}),
  values,
})

const byValue = (row: Row, key: string): SortValue => {
  const v = row.values?.[key]
  if (!v) return null
  return /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v
}
const ids = (rows: Row[]) => rows.map((r) => r.id)

describe('sortTree', () => {
  it('sorts siblings and keeps every child under its parent', () => {
    const rows = [
      row('b', { size: '2' }),
      row('b2', { size: '9' }, 'b'),
      row('b1', { size: '1' }, 'b'),
      row('a', { size: '1' }),
      row('a1', { size: '5' }, 'a'),
    ]
    expect(ids(sortTree(rows, [{ key: 'size' }], byValue))).toEqual(['a', 'a1', 'b', 'b1', 'b2'])
    expect(ids(sortTree(rows, [{ key: 'size', desc: true }], byValue))).toEqual([
      'b',
      'b2',
      'b1',
      'a',
      'a1',
    ])
  })

  it('puts empty values last both ways and keeps ties in manual order', () => {
    const rows = [row('x'), row('t1', { team: 'Web' }), row('t2', { team: 'web' }), row('y')]
    expect(ids(sortTree(rows, [{ key: 'team' }], byValue))).toEqual(['t1', 't2', 'x', 'y'])
    expect(ids(sortTree(rows, [{ key: 'team', desc: true }], byValue))).toEqual([
      't1',
      't2',
      'x',
      'y',
    ])
  })

  it('reads text in natural order and numbers by value', () => {
    const rows = [row('a', { n: 'Task 10' }), row('b', { n: 'task 2' }), row('c', { n: '10' })]
    rows.push(row('d', { n: '9' }))
    expect(ids(sortTree(rows, [{ key: 'n' }], byValue))).toEqual(['d', 'c', 'b', 'a'])
  })

  it('combines keys in the order they were added', () => {
    const rows = [
      row('a', { team: 'Web', size: '3' }),
      row('b', { team: 'Api', size: '5' }),
      row('c', { team: 'Web', size: '1' }),
    ]
    const keys = [{ key: 'team' }, { key: 'size', desc: true }]
    expect(ids(sortTree(rows, keys, byValue))).toEqual(['b', 'a', 'c'])
  })

  it('leaves the rows as they are without keys', () => {
    const rows = [row('b'), row('a')]
    expect(sortTree(rows, [], byValue)).toBe(rows)
  })
})

describe('nextSort', () => {
  it('turns one column ascending, descending, then off', () => {
    let keys = nextSort([], 'size', false)
    expect(keys).toEqual([{ key: 'size' }])
    keys = nextSort(keys, 'size', false)
    expect(keys).toEqual([{ key: 'size', desc: true }])
    expect(nextSort(keys, 'size', false)).toEqual([])
  })

  it('a plain click on another column replaces the sort, Shift adds up to three keys', () => {
    expect(nextSort([{ key: 'a' }], 'b', false)).toEqual([{ key: 'b' }])
    let keys = nextSort([{ key: 'a' }], 'b', true)
    keys = nextSort(keys, 'c', true)
    expect(nextSort(keys, 'd', true)).toEqual([{ key: 'a' }, { key: 'b' }, { key: 'c' }])
    keys = nextSort(keys, 'b', true)
    expect(keys).toEqual([{ key: 'a' }, { key: 'b', desc: true }, { key: 'c' }])
    expect(nextSort(keys, 'b', true)).toEqual([{ key: 'a' }, { key: 'c' }])
  })
})

describe('useSort', () => {
  beforeEach(() => {
    writeSort('g1', [])
    localStorage.clear()
  })

  it('remembers the sort of a Gantt in this browser and shares it between views', () => {
    const one = renderHook(() => useSort('g1'))
    const two = renderHook(() => useSort('g1'))
    act(() => one.result.current[1]([{ key: 'size', desc: true }]))
    expect(two.result.current[0]).toEqual([{ key: 'size', desc: true }])
    expect(JSON.parse(localStorage.getItem('tiko.gantt.sort.g1')!)).toEqual([
      { key: 'size', desc: true },
    ])
    act(() => one.result.current[1]([]))
    expect(localStorage.getItem('tiko.gantt.sort.g1')).toBeNull()
  })
})
