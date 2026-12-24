import { toast } from 'sonner'
import type { GanttContent } from '@/modules/gantt/schema'
import { t } from '@/lib/i18n'

/**
 * A plan's size limit: one live message stays under its 1 MB limit even when a whole plan is
 * pasted or brought back by undo (spec 063). Mirrors GANTT_BYTES in
 * backend/app/domain/modules/__init__.py, which counts the same way.
 */
export const MAX_PLAN_BYTES = 768 * 1024

const encoder = new TextEncoder()

/** Size as compact UTF-8 JSON, with the defaults the server stores (a row's `collapsed`). */
export function planBytes(content: GanttContent) {
  const rows = content.rows.map((row) =>
    row.collapsed === undefined ? { ...row, collapsed: false } : row,
  )
  return encoder.encode(JSON.stringify({ ...content, rows })).length
}

/** True when the change would take the plan past its limit; then says so. */
export function overFull(before: GanttContent, after: GanttContent) {
  const size = planBytes(after)
  if (size <= MAX_PLAN_BYTES || size <= planBytes(before)) return false
  toast(
    t(
      'This plan is full: {kb} KB. Remove rows or stages to add more.',
      '这份计划已满（{kb} KB）。请移除一些行或阶段后再添加。',
    ).replace('{kb}', String(MAX_PLAN_BYTES / 1024)),
    {
      id: 'gantt-bytes-full',
    },
  )
  return true
}
