import { useSyncExternalStore } from 'react'
import type { Row } from '@/modules/gantt/rows'

/** A column to sort by: a field id, or one of the task column's keys. */
export type SortKey = { key: string; desc?: boolean }
export type SortValue = string | number | null

export const NAME = '@name'
export const START = '@start'
export const END = '@end'
export const MAX_SORT_KEYS = 3

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })

/** Empty last both ways; numbers before text; text in natural order. */
function compare(a: SortValue, b: SortValue, desc: boolean) {
  if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1
  let out: number
  if (typeof a === 'number' && typeof b === 'number') out = a - b
  else if (typeof a === 'number') out = -1
  else if (typeof b === 'number') out = 1
  else out = collator.compare(a, b)
  return desc ? -out : out
}

/** Siblings in the order of the keys, ties in the order people gave them; every subtree still
 * follows its row, so a child never leaves its parent. */
export function sortTree(
  rows: Row[],
  keys: SortKey[],
  valueOf: (row: Row, key: string) => SortValue,
): Row[] {
  if (!keys.length) return rows
  const ids = new Set(rows.map((r) => r.id))
  const children = new Map<string | undefined, Row[]>()
  for (const row of rows) {
    const parent = row.parent && ids.has(row.parent) ? row.parent : undefined
    const list = children.get(parent)
    if (list) list.push(row)
    else children.set(parent, [row])
  }
  const values = new Map(rows.map((r) => [r.id, keys.map(({ key }) => valueOf(r, key))]))
  const order = (a: Row, b: Row) => {
    const va = values.get(a.id)!
    const vb = values.get(b.id)!
    for (let i = 0; i < keys.length; i++) {
      const out = compare(va[i], vb[i], Boolean(keys[i].desc))
      if (out) return out
    }
    return 0
  }
  const out: Row[] = []
  const walk = (parent: string | undefined) => {
    // Array.prototype.sort is stable, so equal rows keep their manual order.
    for (const row of [...(children.get(parent) ?? [])].sort(order)) {
      out.push(row)
      walk(row.id)
    }
  }
  walk(undefined)
  return out
}

/** A click: sort by this column alone, ascending, then descending, then not at all. Shift adds
 * it as the next key, or turns it within the keys already set. */
export function nextSort(keys: SortKey[], key: string, add: boolean): SortKey[] {
  const at = keys.findIndex((k) => k.key === key)
  const turned = at < 0 ? { key } : keys[at].desc ? null : { key, desc: true }
  if (!add) return turned ? [turned] : []
  if (at < 0) return keys.length < MAX_SORT_KEYS ? [...keys, { key }] : keys
  return turned ? keys.map((k, i) => (i === at ? turned : k)) : keys.filter((_, i) => i !== at)
}

// Kept in this browser per Gantt: a sort is one person's view, never part of the board.
const PREFIX = 'tiko.gantt.sort.'
const listeners = new Set<() => void>()
const cache = new Map<string, SortKey[]>()
const NONE: SortKey[] = []

function read(id: string): SortKey[] {
  const hit = cache.get(id)
  if (hit) return hit
  let keys = NONE
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(PREFIX + id) ?? '[]')
    if (Array.isArray(stored)) {
      const valid = stored
        .filter((k): k is SortKey => typeof k?.key === 'string')
        .slice(0, MAX_SORT_KEYS)
        .map((k) => (k.desc ? { key: k.key, desc: true } : { key: k.key }))
      if (valid.length) keys = valid
    }
  } catch {
    // Blocked storage or a broken value: no sort.
  }
  cache.set(id, keys)
  return keys
}

export function writeSort(id: string, keys: SortKey[]) {
  cache.set(id, keys.length ? keys : NONE)
  try {
    if (keys.length) localStorage.setItem(PREFIX + id, JSON.stringify(keys))
    else localStorage.removeItem(PREFIX + id)
  } catch {
    // Private mode: the sort lasts until the page reloads.
  }
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The sort of one Gantt, shared by its board copy and its expanded view. */
export function useSort(id: string): [SortKey[], (keys: SortKey[]) => void] {
  const keys = useSyncExternalStore(subscribe, () => read(id))
  return [keys, (next) => writeSort(id, next)]
}
