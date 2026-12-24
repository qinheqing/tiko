import type { Task } from '@/api/tasks'
import { leafDone } from '@/modules/gantt/done'
import type { Row } from '@/modules/gantt/rows'
import type { Stage } from '@/modules/gantt/stages'
import { subtreeEnd } from '@/modules/gantt/tree'
import { t } from '@/lib/i18n'

export type FlagKind = 'risk' | 'blocker'
export type Flag = NonNullable<Stage['flag']>
export type Flags = { blocker: number; risk: number }

/** The worst kind among some flags: a blocker over a risk. */
export const worst = (flags: Flags): FlagKind | undefined =>
  flags.blocker ? 'blocker' : flags.risk ? 'risk' : undefined

/** A flag counts only on an open stage: not ticked, on a row that is not done. */
export function openFlag(stage: Stage, rowDone: boolean): Flag | undefined {
  return rowDone || stage.done ? undefined : stage.flag
}

/** Open flags on a leaf's stages, by kind. */
export function rowFlags(row: Row, task: Task | undefined): Flags {
  const counts = { blocker: 0, risk: 0 }
  const done = leafDone(row, task)
  for (const stage of row.stages ?? []) {
    const flag = openFlag(stage, done)
    if (flag) counts[flag.kind] += 1
  }
  return counts
}

/** Open flags over the leaves of the branch under rows[index]; a parent's own stages are hidden. */
export function branchFlags(
  rows: Row[],
  index: number,
  taskOf: (row: Row) => Task | undefined,
): Flags {
  const parents = new Set(rows.map((r) => r.parent))
  const counts = { blocker: 0, risk: 0 }
  for (const row of rows.slice(index + 1, subtreeEnd(rows, index))) {
    if (parents.has(row.id)) continue
    const own = rowFlags(row, taskOf(row))
    counts.blocker += own.blocker
    counts.risk += own.risk
  }
  return counts
}

/** "1 blocker, 2 risks" */
export function flagsText(flags: Flags) {
  const part = (n: number, en: string, zh: string) =>
    n
      ? t('{n} ' + en + '{s}', '{n} ' + zh)
          .replace('{n}', String(n))
          .replace('{s}', n === 1 ? '' : 's')
      : ''
  return [part(flags.blocker, 'blocker', '个阻塞'), part(flags.risk, 'risk', '个风险')]
    .filter(Boolean)
    .join(', ')
}

/** A flag set from the popover: the reason trimmed, an empty one left out. */
export function flagOf(kind: FlagKind | null, reason: string): Flag | undefined {
  if (!kind) return undefined
  const text = reason.trim()
  return text ? { kind, reason: text } : { kind }
}

/** Sets or clears one stage's flag; cleared, the field goes, so the content reads as before. */
export function flagStage(row: Row, id: string, flag: Flag | undefined): Row {
  if (!row.stages) return row
  const stages = row.stages.map((s) => {
    if (s.id !== id) return s
    const { flag: _old, ...rest } = s
    return flag ? { ...rest, flag } : rest
  })
  return { ...row, stages }
}

// Outside the bar, so the inset rings of the type and of someone away stay as they are.
export const FLAG_RING: Record<FlagKind, string> = {
  // A hairline of the card first, so with the inset ring of someone away they read as two.
  blocker: '0 0 0 1px var(--card), 0 0 0 3px var(--destructive)',
  risk: '0 0 0 1px var(--card), 0 0 0 3px var(--warning)',
}
