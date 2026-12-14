import * as Y from 'yjs'
import { canon } from '@/live/doc'
import {
  byRowId,
  joinGantt,
  LISTS,
  movedRows,
  rowBody,
  splitGantt,
  type GanttParts,
  type RowEntry,
} from '@/live/gantt-shape'

type Item = Record<string, unknown>
const PARTS = ['plan', ...LISTS] as const

const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T

export const isGanttData = (data: Item) => data.kind === 'gantt'

/** A node's data as the canvas reads it: a Gantt's parts joined into `content`. */
export function joinedData(data: Item): Item {
  if (!isGanttData(data) || !('plan' in data)) return data
  const { plan, rows, milestones, links, ...rest } = data
  return { ...rest, content: joinGantt({ plan, rows, milestones, links } as GanttParts) }
}

function freshParts(content: Item): Record<string, unknown> {
  const parts = splitGantt(plain(content))
  return {
    plan: parts.plan,
    rows: new Y.Map(
      Object.entries(parts.rows).map(([id, entry]) => [id, new Y.Map(Object.entries(entry))]),
    ),
    milestones: new Y.Map(Object.entries(parts.milestones)),
    links: new Y.Map(Object.entries(parts.links)),
  }
}

/** The entries of a fresh Gantt node's data map. */
export function ganttEntries(data: Item): [string, unknown][] {
  const { content, ...rest } = data
  return Object.entries({ ...plain(rest), ...freshParts(content as Item) })
}

const byId = (items: unknown) =>
  new Map(((items as Item[] | undefined) ?? []).map((item) => [item.id as string, item]))

/**
 * Writes the change from `before` to `next` into a Gantt's data map: the entries that differ
 * and the places of the rows that moved, nothing else, so edits of other rows that this tab has
 * not seen yet stay. True when `next` still holds a row someone removed: the canvas must pull.
 */
export function writeGantt(data: Y.Map<unknown>, next: Item, before: Item | undefined): boolean {
  const maps = LISTS.map((name) => data.get(name))
  if (!before || !data.has('plan') || !maps.every((map) => map instanceof Y.Map)) {
    for (const key of ['content', ...PARTS]) data.delete(key)
    for (const [key, value] of Object.entries(freshParts(next))) data.set(key, value)
    return false
  }
  let gone = false
  const [rows, milestones, links] = maps as Y.Map<unknown>[]
  const places = byRowId<RowEntry>()
  rows.forEach((row, id) => {
    if (row instanceof Y.Map)
      places[id] = { place: row.get('place') as RowEntry['place'], body: {} }
  })
  const parts = splitGantt(next, places)
  const { rows: _r, milestones: _m, links: _l, ...plan } = before
  if (canon(parts.plan) !== canon(plan)) data.set('plan', plain(parts.plan))

  const was = byId(before.rows)
  const moved = movedRows((before.rows as Item[]) ?? [], (next.rows as Item[]) ?? [])
  for (const id of was.keys()) if (!(id in parts.rows)) rows.delete(id)
  for (const row of (next.rows as Item[]) ?? []) {
    const id = row.id as string
    const entry = parts.rows[id]
    const map = rows.get(id)
    const old = was.get(id)
    if (!(map instanceof Y.Map)) {
      // Seen before and gone now: someone removed it, and the pull takes it off here too.
      if (!old) rows.set(id, new Y.Map(Object.entries(plain(entry))))
      else gone = true
      continue
    }
    // Numbered again with its siblings: only a row still under the same parent here, so a move
    // to another parent that this tab has not pulled yet stays.
    const again = parts.renumbered.has(id) && places[id]?.place.parent === entry.place.parent
    if (moved.has(id) || again) map.set('place', plain(entry.place))
    if (old !== row && (!old || canon(rowBody(old)) !== canon(entry.body)))
      map.set('body', plain(entry.body))
  }
  for (const [name, map] of [
    ['milestones', milestones],
    ['links', links],
  ] as const) {
    const had = byId(before[name])
    const now = parts[name]
    for (const id of had.keys()) if (!Object.hasOwn(now, id)) map.delete(id)
    for (const [id, item] of Object.entries(now)) {
      const old = had.get(id)
      if (old && canon({ ...old, id: undefined }) === canon(item)) continue
      map.set(id, plain(item))
    }
  }
  return gone
}
