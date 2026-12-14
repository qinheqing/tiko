/**
 * A Gantt's content as the live board keeps it: rows, milestones and lines as entries of their
 * own, so two people editing different rows both keep their change (spec 063). Split and joined
 * only here and in backend/app/domain/gantt_shape.py, checked by gantt-shape.fixtures.json.
 */

type Item = Record<string, unknown>
export type RowPlace = { parent?: string; pos: number }
export type RowEntry = { place: RowPlace; body: Item }
export type GanttParts = {
  plan: Item
  rows: Record<string, RowEntry>
  milestones: Record<string, Item>
  links: Record<string, Item>
  /** Rows whose siblings had to be numbered again: their places are written too. */
  renumbered: Set<string>
}

export const LISTS = ['rows', 'milestones', 'links'] as const
const MAX_DEPTH = 5

const isItem = (value: unknown): value is Item =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function rowEntry(value: unknown): RowEntry | null {
  if (!isItem(value) || !isItem(value.place) || !isItem(value.body)) return null
  const { parent, pos } = value.place
  if (typeof pos !== 'number' || (parent !== undefined && typeof parent !== 'string')) return null
  return value as RowEntry
}

/** A dictionary by row id: a row may be called `__proto__` and must stay an entry of its own. */
export const byRowId = <T>(): Record<string, T> => Object.create(null) as Record<string, T>

const byPlace = (rows: Record<string, RowEntry>) => (a: string, b: string) =>
  rows[a].place.pos - rows[b].place.pos || (a < b ? -1 : a > b ? 1 : 0)

/**
 * The content: rows depth first, siblings by position and then id. A row whose parent is gone,
 * or that sits in a ring of parents, goes to the top level after the rest; a row deeper than five
 * levels is lifted to the fifth. An entry of the wrong shape is left out.
 */
export function joinGantt(parts: GanttParts): Item {
  const rows = byRowId<RowEntry>()
  for (const [id, value] of Object.entries(isItem(parts.rows) ? parts.rows : {})) {
    const entry = rowEntry(value)
    if (entry) rows[id] = entry
  }
  const children = new Map<string | undefined, string[]>()
  for (const [id, { place }] of Object.entries(rows)) {
    // A row whose parent is gone waits for the pass after the rest.
    if (place.parent !== undefined && !rows[place.parent]) continue
    const parent = place.parent
    const siblings = children.get(parent)
    if (siblings) siblings.push(id)
    else children.set(parent, [id])
  }
  const order = byPlace(rows)
  for (const ids of children.values()) ids.sort(order)
  const out: Item[] = []
  const placed = new Set<string>()
  const walk = (root: string) => {
    // A stack, not recursion: a forged chain of parents must not overflow it.
    const stack: { id: string; chain: string[] }[] = [{ id: root, chain: [] }]
    while (stack.length) {
      const { id, chain } = stack.pop()!
      if (placed.has(id)) continue
      placed.add(id)
      const lifted = chain.length >= MAX_DEPTH ? chain.slice(0, MAX_DEPTH - 1) : chain
      const parent = lifted.at(-1)
      out.push({ id, ...rowBody(rows[id].body), ...(parent !== undefined && { parent }) })
      const below = [...lifted, id]
      for (const child of [...(children.get(id) ?? [])].reverse()) {
        if (!placed.has(child)) stack.push({ id: child, chain: below })
      }
    }
  }
  for (const id of children.get(undefined) ?? []) walk(id)
  // A row whose parent is gone first, so the rows under it keep it as their parent; then rings.
  const rest = Object.keys(rows).sort(order)
  for (const id of rest) {
    const parent = rows[id].place.parent
    if (!placed.has(id) && parent !== undefined && !rows[parent]) walk(id)
  }
  for (const id of rest) if (!placed.has(id)) walk(id)
  return {
    ...parts.plan,
    rows: out,
    milestones: items(parts.milestones),
    links: items(parts.links),
  }
}

/** A row without its id and parent: what its entry keeps as `body`. */
export function rowBody(body: Item): Item {
  const { id: _id, parent: _parent, ...rest } = body
  return rest
}

function items(map: unknown): Item[] {
  if (!isItem(map)) return []
  return Object.keys(map)
    .sort()
    .flatMap((id) => (isItem(map[id]) ? [{ ...map[id], id }] : []))
}

/**
 * The parts of a content. A row keeps its position from `before` while it stays among the same
 * siblings in the same order, so a save that keeps the order writes no positions and a move
 * writes the moved rows only.
 */
export function splitGantt(content: Item, before: Record<string, RowEntry> = {}): GanttParts {
  const {
    rows = [],
    milestones = [],
    links = [],
    ...plan
  } = content as Item & {
    rows?: Item[]
    milestones?: Item[]
    links?: Item[]
  }
  const groups = new Map<string | undefined, Item[]>()
  for (const row of rows) {
    const parent = typeof row.parent === 'string' ? row.parent : undefined
    const siblings = groups.get(parent)
    if (siblings) siblings.push(row)
    else groups.set(parent, [row])
  }
  const out = byRowId<RowEntry>()
  const renumbered = new Set<string>()
  for (const [parent, siblings] of groups) {
    const ids = siblings.map((row) => row.id as string)
    const { pos, again } = placed(ids, (id) => {
      const was = rowEntry(before[id])
      return was && was.place.parent === parent ? was.place.pos : undefined
    })
    if (again) ids.forEach((id) => renumbered.add(id))
    siblings.forEach((row, index) => {
      const id = ids[index]
      out[id] = {
        place: { ...(parent !== undefined && { parent }), pos: pos[index] },
        body: rowBody(row),
      }
    })
  }
  const byId = (list: Item[]) => Object.fromEntries(list.map(({ id, ...rest }) => [id, rest]))
  return { plan, rows: out, milestones: byId(milestones), links: byId(links), renumbered }
}

/**
 * Positions for siblings in this order: the longest run of known positions that already rises
 * stays, the others go between their kept neighbours.
 */
export function positions(ids: string[], known: (id: string) => number | undefined): number[] {
  return placed(ids, known).pos
}

function placed(ids: string[], known: (id: string) => number | undefined) {
  const kept = risingRun(ids, known)
  const out = ids.map((id, index) => (kept.has(index) ? known(id)! : NaN))
  let index = 0
  while (index < ids.length) {
    if (kept.has(index)) {
      index++
      continue
    }
    let end = index
    while (end < ids.length && !kept.has(end)) end++
    const low = index > 0 ? out[index - 1] : undefined
    const high = end < ids.length ? out[end] : undefined
    const count = end - index
    for (let i = 0; i < count; i++) {
      out[index + i] =
        low === undefined
          ? high === undefined
            ? i
            : high - (count - i)
          : high === undefined
            ? low + 1 + i
            : low + ((high - low) * (i + 1)) / (count + 1)
    }
    index = end
  }
  // Equal neighbours or a gap worn down to nothing leave no room: the siblings are numbered
  // again, and the writer stores every place that changed.
  const ordered = out.every(
    (pos, i) => i === 0 || out[i - 1] < pos || (out[i - 1] === pos && ids[i - 1] < ids[i]),
  )
  return ordered ? { pos: out, again: false } : { pos: ids.map((_, i) => i), again: true }
}

/** Indices of the longest run of known positions that rises, by patience sorting. */
function risingRun(ids: string[], known: (id: string) => number | undefined): Set<number> {
  const less = (a: number, b: number) => {
    const [pa, pb] = [known(ids[a])!, known(ids[b])!]
    return pa < pb || (pa === pb && ids[a] < ids[b])
  }
  // Longest rising run by patience sorting; `tails[k]` ends the best run of length k + 1.
  const tails: number[] = []
  const back = new Array<number>(ids.length).fill(-1)
  ids.forEach((id, index) => {
    if (known(id) === undefined) return
    let lo = 0
    let hi = tails.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (less(tails[mid], index)) lo = mid + 1
      else hi = mid
    }
    back[index] = lo > 0 ? tails[lo - 1] : -1
    tails[lo] = index
  })
  const kept = new Set<number>()
  for (let at = tails.at(-1) ?? -1; at !== -1; at = back[at]) kept.add(at)
  return kept
}

/**
 * Rows this change put somewhere else: under another parent, new, or out of their order among
 * the siblings they had. Only their places are written, so a move by someone else that this tab
 * has not seen yet is not undone.
 */
export function movedRows(before: Item[], after: Item[]): Set<string> {
  const groups = (rows: Item[]) => {
    const out = new Map<unknown, string[]>()
    for (const row of rows) {
      const siblings = out.get(row.parent)
      if (siblings) siblings.push(row.id as string)
      else out.set(row.parent, [row.id as string])
    }
    return out
  }
  const was = groups(before)
  const moved = new Set<string>()
  for (const [parent, ids] of groups(after)) {
    const index = new Map((was.get(parent) ?? []).map((id, at) => [id, at]))
    const kept = risingRun(ids, (id) => index.get(id))
    ids.forEach((id, at) => {
      if (!kept.has(at)) moved.add(id)
    })
  }
  return moved
}
