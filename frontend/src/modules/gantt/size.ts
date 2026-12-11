import { toast } from 'sonner'
import type { GanttContent } from '@/modules/gantt/schema'

/**
 * A plan's size limit: one live message stays under its 1 MB limit even when a whole plan is
 * pasted or brought back by undo (spec 063). Mirrors GANTT_BYTES in
 * backend/app/domain/modules/__init__.py, which counts the same way.
 */
export const MAX_PLAN_BYTES = 768 * 1024

const encoder = new TextEncoder()

/** Size as compact UTF-8 JSON. */
export function planBytes(content: GanttContent) {
  return encoder.encode(JSON.stringify(content)).length
}

/** True when the change would take the plan past its limit; then says so. */
export function overFull(before: GanttContent, after: GanttContent) {
  const size = planBytes(after)
  if (size <= MAX_PLAN_BYTES || size <= planBytes(before)) return false
  toast(`This plan is full: ${MAX_PLAN_BYTES / 1024} KB. Remove rows or stages to add more.`, {
    id: 'gantt-bytes-full',
  })
  return true
}
