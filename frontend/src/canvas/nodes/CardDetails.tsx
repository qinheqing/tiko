import { ExternalLink, Maximize2, Minimize2 } from 'lucide-react'
import { useT } from '@/lib/i18n'
import type { Task } from '@/api/tasks'
import { Button } from '@/components/ui/button'
import { relativeTime } from '@/lib/time'
import { cn } from '@/lib/utils'
import { StatusLozenge, TypeIcon } from '@/canvas/nodes/TaskBits'
import { sourceName } from '@/sources/registry'
import { SourceMark } from '@/sources/SourceMark'
import { useTaskLinkProps } from '@/lib/task-links'
import { formatDate, parseDay } from '@/modules/gantt/timeline'

type Props = {
  task: Task
  collapsed: boolean
  onToggleCollapsed: () => void
}

/** White on the label's own color while it reads (WCAG AA, 4.5:1), black otherwise. */
function textOn(hex: string) {
  const [r, g, b] = [0, 2, 4].map((i) => {
    const channel = parseInt(hex.slice(i, i + 2), 16) / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
  // Contrast with white is 1.05 / (L + 0.05). Past AA black always has the higher contrast.
  return 1.05 / (luminance + 0.05) >= 4.5 ? '#fff' : '#000'
}

function LabelChip({ name, color }: { name: string; color: string }) {
  return (
    <li
      className={cn(
        'max-w-full truncate rounded-full border border-black/10 px-1.5 text-[11px] leading-4 font-medium dark:border-white/15',
        !color && 'bg-muted text-muted-foreground',
      )}
      style={color ? { backgroundColor: `#${color}`, color: textOn(color) } : undefined}
      // A long label is cut to the mini-card's width; the full name is on hover.
      title={name}
    >
      {name}
    </li>
  )
}

/** "Mon Nov 30", with the year when it is not this one. */
function trackerDate(iso: string) {
  const day = parseDay(iso)
  return formatDate(day, Number(iso.slice(0, 4)) !== new Date().getFullYear())
}

/** Mini-card: who has the task, when it last moved, what its tracker adds, and a way there. */
export function CardDetails({ task, collapsed, onToggleCollapsed }: Props) {
  const t = useT()
  const linkProps = useTaskLinkProps()
  const done = task.status_category === 'done'
  const updated = relativeTime(task.updated)
  // A CalDAV task has no assignee, and its list stands where other trackers show the key.
  const caldav = task.source === 'caldav'
  const rows: [string, string | null][] = [
    ...(caldav && !task.assignee_name
      ? []
      : [
          [t('Assignee', '负责人'), task.assignee_name ?? t('Unassigned', '未分配')] as [
            string,
            string,
          ],
        ]),
    // A tracker without priorities gets no empty row.
    ...(task.priority_name
      ? [[t('Priority', '优先级'), task.priority_name] as [string, string]]
      : []),
    ...(task.start ? [[t('Start', '开始日期'), trackerDate(task.start)] as [string, string]] : []),
    ...(task.due ? [[t('Due', '截止日期'), trackerDate(task.due)] as [string, string]] : []),
    [t('Updated', '更新时间'), updated],
    ...(task.rows ?? []).map((row): [string, string] => [row.label, row.value]),
  ]
  const labels = task.labels ?? []

  return (
    <div className="flex flex-col gap-2.5 text-[13px] leading-5">
      <div className="flex items-center gap-1.5">
        <span className="text-muted-foreground">
          <TypeIcon typeName={task.type_name} />
        </span>
        <span className={cn('text-primary font-mono text-xs tabular-nums', done && 'line-through')}>
          {caldav ? task.type_name : task.key}
        </span>
        <StatusLozenge task={task} />
      </div>
      <p className={cn('text-sm leading-[1.35]', done && 'text-muted-foreground')}>
        {task.summary}
      </p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd
              className={cn(!value && 'text-muted-foreground')}
              title={label === t('Updated', '更新时间') && task.updated ? task.updated : undefined}
            >
              {value ?? '—'}
            </dd>
          </div>
        ))}
      </dl>
      {labels.length > 0 && (
        <ul aria-label={t('Labels', '标签')} className="flex flex-wrap gap-1">
          {labels.map((label) => (
            <LabelChip key={label.name} {...label} />
          ))}
        </ul>
      )}
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" size="sm" onClick={onToggleCollapsed}>
          {collapsed ? <Maximize2 strokeWidth={1.75} /> : <Minimize2 strokeWidth={1.75} />}
          {collapsed ? t('Expand card', '展开卡片') : t('Collapse card', '折叠卡片')}
        </Button>
        {/* Some trackers give no page for a task, as most CalDAV servers do. */}
        {task.url && (
          // "Open" alone: "Open in the demo tracker" did not fit next to Collapse card.
          <Button variant="outline" size="sm" asChild>
            <a
              href={task.url}
              {...linkProps}
              aria-label={t('Open in {name}', '在{name}中打开').replace(
                '{name}',
                sourceName(task.source),
              )}
              title={t('Open in {name}', '在{name}中打开').replace(
                '{name}',
                sourceName(task.source),
              )}
            >
              <SourceMark source={task.source} />
              {t('Open', '打开')}
              <ExternalLink strokeWidth={1.75} />
            </a>
          </Button>
        )}
      </div>
    </div>
  )
}
