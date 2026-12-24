import {
  CalendarSync,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  GripVertical,
  ListIndentDecrease,
  ListIndentIncrease,
  ListPlus,
  ListTree,
  OctagonAlert,
  PinOff,
  TriangleAlert,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useContext, useState, type PointerEvent } from 'react'
import type { Task } from '@/api/tasks'
import { Checkbox } from '@/components/ui/checkbox'
import { TypeIcon } from '@/canvas/nodes/TaskBits'
import type { Row } from '@/modules/gantt/rows'
import { INDENT } from '@/modules/gantt/drag'
import { cn } from '@/lib/utils'
import { BoardSourcesContext } from '@/sources/board-sources'
import { credentialName, shortKey, sourceName } from '@/sources/registry'
import { BoardSourceMark } from '@/sources/SourceMark'
import { useTaskLinkProps } from '@/lib/task-links'
import { useReadOnly } from '@/canvas/readonly'
import { flagsText, worst, type Flags } from '@/modules/gantt/flags'
import { useT } from '@/lib/i18n'
import { fill } from '@/modules/text'

type Props = {
  row: Row
  depth: number
  hasChildren: boolean
  height: number
  task?: Task
  /** Where the task opens in the tracker; only from its own button, never from a drag. */
  url?: string
  /** A row just added by the user opens with its title in edit mode. */
  fresh?: boolean
  onTitle: (title: string) => void
  onRemove: () => void
  onToggle: () => void
  onIndent: () => void
  onOutdent: () => void
  onAddChild: () => void
  /** Offers the tasks under and linked to the row's task in its tracker; undefined without one. */
  onBring?: () => void
  /** A press on the row, which may become a drag; the Gantt tracks the pointer from here. */
  onPress: (event: PointerEvent) => void
  /** A press on the row's blank space: a drag draws a lasso, a click picks the row. */
  onLasso?: (event: PointerEvent) => void
  /** Whether the bar follows the tracker's dates; undefined for a row that cannot. */
  follow?: boolean
  onFollow?: (follow: boolean) => void
  /** A leaf's done, ticked here or read from the tracker. */
  done?: boolean
  /** Ticks a row tiko owns; undefined for a task row and for viewers. */
  onDone?: (done: boolean) => void
  /** A parent's done leaves over all leaves of its branch. */
  progress?: { done: number; total: number }
  /** Open risks and blockers on the row's stages, or over a parent's branch; Planning on. */
  flags?: Flags
}

/** The row's label: drag it to reorder, or out of the module to put it back on the board. */
export function GanttLabel({
  row,
  depth,
  hasChildren,
  height,
  task,
  url,
  fresh,
  onTitle,
  onRemove,
  onToggle,
  onIndent,
  onOutdent,
  onAddChild,
  onBring,
  onPress,
  onLasso,
  follow,
  onFollow,
  done: leafDone = false,
  onDone,
  progress,
  flags,
}: Props) {
  const t = useT()
  const readOnly = useReadOnly()
  const linkProps = useTaskLinkProps()
  const { mixed } = useContext(BoardSourcesContext)
  const [editing, setEditing] = useState(Boolean(fresh))

  const down = (event: PointerEvent) => {
    if ((event.target as Element).closest('a, button, input')) return
    event.currentTarget.setPointerCapture(event.pointerId)
    // The row's own background, past its title, in its indent or between its hover buttons, is
    // blank space: a drag there draws a lasso, a click picks the row.
    const blank =
      event.target === event.currentTarget ||
      (event.target as Element).hasAttribute('data-row-actions')
    if (onLasso && blank) onLasso(event)
    else onPress(event)
  }

  const done = task?.status_category === 'done'
  const name = row.key ?? (row.title || t('row', '行'))
  return (
    <div
      onPointerDown={down}
      // The press captures the pointer, so the double-click lands here and not on the title.
      onDoubleClick={(event) => {
        if (!row.key && !(event.target as Element).closest('a, button, input')) setEditing(true)
      }}
      className="group/label flex items-center gap-1 border-b border-border/60 pr-1 select-none [&>:not(button)]:cursor-grab"
      style={{ height, paddingLeft: 4 + depth * INDENT }}
    >
      {/* The mark takes the grip's place until hover, so the title keeps its room. */}
      {mixed && row.key && (
        <span className="flex shrink-0 group-hover/label:hidden">
          <BoardSourceMark source={task?.source ?? row.source} />
        </span>
      )}
      <GripVertical
        className={cn(
          'text-muted-foreground/60 size-3.5 shrink-0',
          mixed && row.key && 'hidden group-hover/label:block',
        )}
      />
      {hasChildren ? (
        <button
          type="button"
          aria-label={fill(
            row.collapsed ? t('Expand {name}', '展开{name}') : t('Collapse {name}', '折叠{name}'),
            { name },
          )}
          aria-expanded={!row.collapsed}
          onClick={onToggle}
          className="text-muted-foreground hover:text-foreground pointer-events-auto -mx-0.5 shrink-0 rounded-sm"
        >
          {row.collapsed ? (
            <ChevronRight className="size-3.5" />
          ) : (
            <ChevronDown className="size-3.5" />
          )}
        </button>
      ) : (
        <span className="w-2.5 shrink-0" />
      )}
      {!hasChildren && (
        <Checkbox
          checked={leafDone}
          disabled={!onDone}
          onCheckedChange={(checked) => onDone?.(checked === true)}
          aria-label={t('{action}: {name}', '{action}：{name}')
            .replace(
              '{action}',
              leafDone ? t('Mark not done', '标记为未完成') : t('Mark done', '标记为完成'),
            )
            .replace('{name}', name)}
          title={
            row.key
              ? fill(
                  leafDone
                    ? t('Done in {tracker}', '{tracker}中已完成')
                    : t('Open in {tracker}', '{tracker}中未完成'),
                  { tracker: task ? sourceName(task.source) : t('the tracker', '跟踪器') },
                )
              : undefined
          }
          className={cn(
            'data-checked:border-status-done-foreground data-checked:bg-status-done-foreground mr-0.5 size-3.5',
            // A tracker task's box only follows the tracker: dimmed until done, never clickable.
            // A viewer's box of a row tiko owns keeps full strength.
            row.key
              ? 'disabled:cursor-not-allowed disabled:not-data-checked:opacity-40'
              : 'disabled:cursor-default disabled:opacity-100',
          )}
        />
      )}
      {row.key ? (
        <span
          className={cn(
            'flex min-w-0 items-center gap-1',
            done && 'text-muted-foreground',
            hasChildren && 'font-semibold',
          )}
        >
          {task && task.state !== 'private' && <TypeIcon typeName={task.type_name} />}
          {/* A viewer has no hover actions, so the key itself opens the task. */}
          {readOnly && url ? (
            <a
              href={url}
              {...linkProps}
              className={cn(
                'pointer-events-auto shrink-0 font-medium hover:underline',
                done && 'line-through',
              )}
            >
              {shortKey(task?.source ?? row.source, row.key, task?.type_name)}
            </a>
          ) : (
            <span className={cn('shrink-0 font-medium', done && 'line-through')}>
              {shortKey(task?.source ?? row.source, row.key, task?.type_name)}
            </span>
          )}
          <span className={cn('truncate', done && 'line-through')} title={task?.summary}>
            {task?.state === 'not_found'
              ? t('not found', '未找到')
              : task?.state === 'no_token'
                ? [
                    task.summary,
                    `connect your ${sourceName(task.source)} ${credentialName(task.source)}`,
                  ]
                    .filter(Boolean)
                    .join(' · ')
                : task?.state === 'not_connected'
                  ? [
                      task.summary,
                      fill(t('{tracker} is not connected here', '尚未在此连接{tracker}'), {
                        tracker: sourceName(task.source),
                      }),
                    ]
                      .filter(Boolean)
                      .join(' · ')
                  : task?.summary}
          </span>
        </span>
      ) : editing ? (
        <input
          autoFocus
          defaultValue={row.title}
          maxLength={200}
          aria-label={t('Row title', '行标题')}
          className="bg-background min-w-0 flex-1 rounded-sm border px-1 outline-none"
          onBlur={(event) => {
            setEditing(false)
            if (event.target.value !== row.title) onTitle(event.target.value)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur()
            if (event.key === 'Escape') setEditing(false)
          }}
        />
      ) : (
        <span
          className={cn(
            'truncate',
            !row.title && 'text-muted-foreground',
            hasChildren && 'font-semibold',
            leafDone && 'text-muted-foreground line-through',
          )}
        >
          {row.title || t('Untitled', '无标题')}
        </span>
      )}
      {progress && progress.total > 0 && (
        <span
          title={fill(t('{done} of {total} done', '已完成 {done}/{total}'), {
            done: progress.done,
            total: progress.total,
          })}
          className={cn(
            'text-muted-foreground shrink-0 pl-1 text-[12px] tabular-nums',
            progress.done === progress.total && 'text-status-done-foreground font-medium',
          )}
        >
          {progress.done}/{progress.total}
        </span>
      )}
      {flags && <FlagMark flags={flags} count={hasChildren} />}
      <span
        data-row-actions
        // Out of sight but in the tab order: hover or keyboard focus shows them.
        className="bg-panel sr-only ml-auto shrink-0 items-center focus-within:not-sr-only focus-within:flex group-hover/label:not-sr-only group-hover/label:flex"
      >
        {url && (
          <RowAction
            label={fill(t('Open {name} in the tracker', '在跟踪器中打开{name}'), { name })}
            Icon={ExternalLink}
            href={url}
          />
        )}
        {follow !== undefined && onFollow && (
          <RowAction
            label={
              follow
                ? fill(t('Keep own dates for {name}', '{name}保留自己的日期'), { name })
                : fill(t('Follow tracker dates for {name}', '{name}跟随跟踪器的日期'), { name })
            }
            Icon={follow ? PinOff : CalendarSync}
            onClick={() => onFollow(!follow)}
          />
        )}
        {onBring && (
          <RowAction
            label={fill(t('Bring along with {name}…', '连同{name}一并移到…'), { name })}
            Icon={ListTree}
            onClick={onBring}
          />
        )}
        <RowAction
          label={fill(t('Add a task under {name}', '在{name}下添加任务'), { name })}
          Icon={ListPlus}
          onClick={onAddChild}
        />
        {depth > 0 && (
          <RowAction
            label={fill(t('Outdent {name}', '减少{name}的缩进'), { name })}
            Icon={ListIndentDecrease}
            onClick={onOutdent}
          />
        )}
        <RowAction
          label={fill(t('Indent {name}', '增加{name}的缩进'), { name })}
          Icon={ListIndentIncrease}
          onClick={onIndent}
        />
        <RowAction
          label={fill(t('Remove {name}', '移除{name}'), { name })}
          Icon={X}
          onClick={onRemove}
        />
      </span>
    </div>
  )
}

function RowAction({
  label,
  Icon,
  onClick,
  href,
}: {
  label: string
  Icon: LucideIcon
  onClick?: () => void
  href?: string
}) {
  const className = 'text-muted-foreground hover:text-foreground rounded-sm p-0.5'
  const linkProps = useTaskLinkProps()
  if (href) {
    return (
      <a href={href} {...linkProps} aria-label={label} title={label} className={className}>
        <Icon className="size-3.5" />
      </a>
    )
  }
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className={className}>
      <Icon className="size-3.5" />
    </button>
  )
}

/** The worst open flag of a row, with a count on a parent so a folded group still tells. */
function FlagMark({ flags, count }: { flags: Flags; count: boolean }) {
  const kind = worst(flags)
  if (!kind) return null
  const Icon = kind === 'blocker' ? OctagonAlert : TriangleAlert
  const text = flagsText(flags)
  return (
    <span
      role="img"
      aria-label={text}
      title={text}
      data-flag={kind}
      className={cn(
        'flex shrink-0 items-center gap-0.5 pl-1 text-[12px] font-medium tabular-nums',
        kind === 'blocker' ? 'text-destructive' : 'text-warning',
      )}
    >
      <Icon className="size-3.5" strokeWidth={2} />
      {count && flags.blocker + flags.risk}
    </span>
  )
}
