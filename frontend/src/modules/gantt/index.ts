import { ChartGantt } from 'lucide-react'
import { GanttControls, GanttModule } from '@/modules/gantt/GanttModule'
import { acceptCard, bodyHeight, panelSticks, rowTask, timelineLeft } from '@/modules/gantt/rows'
import { ganttDefaults, ganttSchema } from '@/modules/gantt/schema'
import { defineModule } from '@/modules/types'
import { t } from '@/lib/i18n'

export const gantt = defineModule({
  kind: 'gantt',
  // Read when shown, so the gallery and the node follow the interface language.
  get name() {
    return t('Gantt', '甘特图')
  },
  get description() {
    return t(
      'Plan live tasks on a timeline with quarters, months and weeks.',
      '在按季度、月和周划分的时间轴上规划实时任务。',
    )
  },
  Icon: ChartGantt,
  size: { width: 960, height: 320 },
  minSize: { width: 480, height: 200 },
  minHeight: bodyHeight,
  expandable: true,
  expandedInset: (content, planning, width) =>
    panelSticks(content, planning.enabled, width) ? timelineLeft(content, planning.enabled) : 0,
  defaults: ganttDefaults,
  schema: ganttSchema,
  keys: (content) => content.rows.flatMap((row) => rowTask(row) ?? []),
  View: GanttModule,
  Controls: GanttControls,
  acceptCard,
  searchable: (content) => [
    ...content.rows.map((row) => ({
      kind: 'row' as const,
      key: row.key,
      source: row.source,
      text: row.title,
    })),
    ...content.milestones.map((m) => ({ kind: 'milestone' as const, text: m.title })),
  ],
})
