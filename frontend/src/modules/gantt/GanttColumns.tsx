import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, ChevronDown, Plus } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react'
import {
  addField,
  addTrackerField,
  findTrackerFields,
  listFieldSources,
  storeField,
  type Field,
  type FieldType,
} from '@/api/planning'
import type { Task } from '@/api/tasks'
import { sourceName } from '@/sources/registry'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import {
  ADD_COLUMN_WIDTH,
  cellValue,
  COLLAPSED_WIDTH,
  COLUMN_WIDTH,
  COLUMN_WIDTHS,
  columnWidth,
  MAX_COLUMNS,
  MORE_COLUMNS_WIDTH,
  fits,
  isCollapsed,
  MAX_VALUE,
  setColumnWidth,
  setValue,
  splitOptions,
  toggleCollapsed,
  toggleColumn,
  trackerLabel,
  trackerValues,
} from '@/modules/gantt/fields'
import { ColumnResizer } from '@/modules/gantt/ColumnResizer'
import { SortArrow } from '@/modules/gantt/GanttSort'
import type { SortKey } from '@/modules/gantt/sort'
import { HEADER, type Row } from '@/modules/gantt/rows'
import type { Edit, GanttContent } from '@/modules/gantt/schema'
import { Shift } from '@/modules/gantt/drag-store'
import type { RowView } from '@/modules/gantt/useRowWindow'
import { Windowed } from '@/modules/gantt/Windowed'
import { cn } from '@/lib/utils'
import { toastError } from '@/lib/toast'
import { useT } from '@/lib/i18n'
import { fill } from '@/modules/text'

type Props = {
  content: GanttContent
  /** The columns that fit; `hidden` more wait for the expanded view. */
  shown: string[]
  hidden: number
  onMore?: () => void
  /** The rows shown; those in view are drawn. */
  rows: Row[]
  view: RowView
  pinned: number[]
  /** Rows picked in the task column, tinted here too. */
  selected?: ReadonlySet<string>
  fields: Field[]
  /** The row's task, for columns read from its tracker. */
  taskOf?: (row: Row) => Task | undefined
  rowHeight: number
  /** Height of the Time off lane, kept empty here so cells stay level with their rows. */
  lane: number
  /** Expanded: the header sticks this far from the top while rows scroll. */
  stickTop?: number
  onChange: (content: GanttContent) => void
  /** A width drag: drawn as it goes, written on release. */
  drag: (edit: Edit) => void
  onRow: (row: Row) => void
  /** This person's sort, kept in their browser (spec 064). */
  sort?: SortKey[]
  onSort?: (key: string, add: boolean) => void
}

/** Field columns between the titles and the timeline; an empty cell shows its parent's value. */
export function GanttColumns({
  content,
  shown,
  hidden,
  onMore,
  rows,
  view,
  pinned,
  selected,
  fields,
  taskOf,
  rowHeight,
  lane,
  stickTop,
  onChange,
  drag,
  onRow,
  sort = [],
  onSort,
}: Props) {
  const t = useT()
  const fieldOf = (id: string) => fields.find((f) => f.id === id)
  const nameOf = (id: string) => fieldOf(id)?.name ?? t('Unknown', '未知')
  const more =
    hidden === 1
      ? t('1 more column', '还有 1 列')
      : t('{n} more columns', '还有 {n} 列').replace('{n}', String(hidden))
  const root = useRef<HTMLDivElement>(null)
  // Folding swaps the button for another one; a keyboard user keeps focus on the column.
  const refocus = useRef<string | null>(null)
  useEffect(() => {
    const id = refocus.current
    if (!id) return
    refocus.current = null
    root.current?.querySelector<HTMLElement>(`[data-fold="${CSS.escape(id)}"]`)?.focus()
  })
  const fold = (id: string, event: MouseEvent) => {
    // A mouse click leaves focus to the board, which listens for its keys.
    if (event.detail === 0) refocus.current = id
    onChange(toggleCollapsed(content, id))
  }
  return (
    <div ref={root} data-gantt-columns className="relative flex shrink-0 flex-col border-r">
      <div
        className={cn('flex shrink-0 border-b', stickTop !== undefined && 'bg-panel sticky z-20')}
        style={{ height: HEADER, top: stickTop }}
      >
        {shown.map((id) => {
          // A collapsed column is a spacer here; its strip is drawn over the whole block below.
          if (isCollapsed(content, id))
            return <div key={id} className="shrink-0" style={{ width: COLLAPSED_WIDTH }} />
          const hint = t('{name} · Collapse', '{name} · 折叠').replace('{name}', nameOf(id))
          return (
            <div
              key={id}
              className="group/column relative flex shrink-0 border-r"
              style={{ width: columnWidth(content, id) }}
            >
              <button
                type="button"
                title={hint}
                aria-label={hint}
                aria-expanded
                data-fold={id}
                className={cn(
                  'text-muted-foreground hover:text-foreground hover:bg-accent flex size-full min-w-0 items-center justify-center px-1.5 text-center font-medium',
                  // An arrow in use keeps its room; an idle one shows over the name on hover.
                  sort.some((k) => k.key === id) && 'pr-6',
                )}
                onClick={(event) => fold(id, event)}
              >
                <span className="truncate">{nameOf(id)}</span>
              </button>
              {onSort && <SortArrow name={nameOf(id)} field={id} keys={sort} onSort={onSort} />}
              <ColumnResizer
                label={t('Resize the {name} column', '调整“{name}”列的宽度').replace(
                  '{name}',
                  nameOf(id),
                )}
                width={columnWidth(content, id)}
                min={COLUMN_WIDTHS.min}
                max={COLUMN_WIDTHS.max}
                onWidth={(width) => drag((plan) => setColumnWidth(plan, id, width))}
                onReset={() => onChange(setColumnWidth(content, id, COLUMN_WIDTH))}
              />
            </div>
          )
        })}
        {hidden > 0 && (
          <button
            type="button"
            aria-label={t('{more} · Expand', '{more} · 展开').replace('{more}', more)}
            title={t('{more} · Expand', '{more} · 展开').replace('{more}', more)}
            // Viewers expand too: the board turns their module body off, not this button.
            className="text-muted-foreground hover:text-foreground hover:bg-accent pointer-events-auto flex shrink-0 items-center justify-center border-r text-xs tabular-nums"
            style={{ width: MORE_COLUMNS_WIDTH }}
            onClick={onMore}
          >
            +{hidden}
          </button>
        )}
        <ColumnPicker content={content} fields={fields} onChange={onChange} />
      </div>
      {lane > 0 && <div className="bg-muted shrink-0 border-b" style={{ height: lane }} />}
      <Windowed
        view={view}
        items={rows}
        pinned={pinned}
        height={rowHeight}
        keyOf={(row) => row.id}
        render={(row) => (
          <Shift key={row.id} id={row.id} selected={selected?.has(row.id)}>
            <div className="flex shrink-0 border-b border-border/60" style={{ height: rowHeight }}>
              {shown.map((id) => {
                if (isCollapsed(content, id))
                  return <div key={id} className="shrink-0" style={{ width: COLLAPSED_WIDTH }} />
                const field = fieldOf(id)
                if (field?.kind === 'tracker') {
                  const items = trackerValues(field, taskOf?.(row))
                  return (
                    <TrackerCell
                      key={id}
                      field={field}
                      items={items}
                      width={columnWidth(content, id)}
                    />
                  )
                }
                const { value, own } = cellValue(content.rows, row, id)
                return (
                  <Cell
                    key={id}
                    field={fieldOf(id)}
                    label={t('{name} of {row}', '{row}的{name}')
                      .replace('{name}', nameOf(id))
                      .replace('{row}', row.title || row.key || t('row', '行'))}
                    value={own ? value : ''}
                    inherited={own ? '' : value}
                    width={columnWidth(content, id)}
                    onSave={(text) => onRow(setValue(row, id, text))}
                  />
                )
              })}
              {hidden > 0 && (
                <div className="shrink-0 border-r" style={{ width: MORE_COLUMNS_WIDTH }} />
              )}
              <div style={{ width: ADD_COLUMN_WIDTH }} />
            </div>
          </Shift>
        )}
      />
      {shown.map((id, i) => {
        if (!isCollapsed(content, id)) return null
        const left = shown.slice(0, i).reduce((sum, c) => sum + columnWidth(content, c), 0)
        const hint = t('{name} · Expand', '{name} · 展开').replace('{name}', nameOf(id))
        return (
          <button
            key={id}
            type="button"
            title={hint}
            aria-label={hint}
            aria-expanded={false}
            data-fold={id}
            className="bg-panel text-muted-foreground hover:text-foreground absolute inset-y-0 z-30 border-r font-medium"
            style={{ left, width: COLLAPSED_WIDTH }}
            onClick={(event) => fold(id, event)}
          >
            <span className="bg-muted/40 hover:bg-accent flex size-full justify-center pt-2">
              <span
                className="sticky h-fit whitespace-nowrap [writing-mode:vertical-rl]"
                style={{ top: (stickTop ?? 0) + 8 }}
              >
                {nameOf(id)}
              </span>
            </span>
          </button>
        )
      })}
    </div>
  )
}

/** A tracker's value: read only, never a parent's (spec 061). */
function TrackerCell({ field, items, width }: { field: Field; items: string[]; width: number }) {
  const t = useT()
  const text = items
    .map((i) => trackerLabel(field, i))
    .map((i) => (i.length > MAX_VALUE ? `${i.slice(0, MAX_VALUE)}…` : i))
    .join(', ')
  return (
    <div
      title={fill(t('{text}From {source}: {name}', '{text}来自{source}：{name}'), {
        text: text ? fill(t('{text}. ', '{text}。'), { text }) : '',
        source: sourceName(field.source ?? ''),
        name: field.name,
      })}
      className="flex h-full cursor-default items-center justify-center truncate border-r px-1.5 text-center"
      style={{ width }}
    >
      <span className="truncate">{text}</span>
    </div>
  )
}

const CELL =
  'placeholder:text-muted-foreground hover:bg-accent focus:bg-card focus:ring-primary h-full min-w-0 truncate border-r bg-transparent px-1.5 text-center outline-none focus:ring-1 focus:ring-inset'

/** Typed straight in, or picked for a list field; saved on blur or Enter, Escape keeps the old value. */
function Cell({
  field,
  label,
  value,
  inherited,
  width,
  onSave,
}: {
  field?: Field
  label: string
  value: string
  inherited: string
  width: number
  onSave: (text: string) => void
}) {
  // Null while not typing, so a value changed by someone else shows at once.
  const t = useT()
  const [draft, setDraft] = useState<string | null>(null)
  const cancel = useRef(false)
  if (field?.type === 'list') {
    // A value no longer among the options stays shown until someone picks another.
    const choices =
      value && !field.options.includes(value) ? [value, ...field.options] : field.options
    return (
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onSave(event.target.value)}
        className={cn(
          CELL,
          'text-foreground appearance-none [&>option]:bg-card [&>option]:text-foreground',
          !value && 'text-muted-foreground',
        )}
        style={{ width }}
      >
        <option value="">{inherited}</option>
        {choices.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    )
  }
  const save = () => {
    const next = (draft ?? value).trim()
    setDraft(null)
    const ok = fits(field, next)
    if (!cancel.current && ok && next !== value) onSave(next)
    if (!ok && !cancel.current)
      toastError(
        new Error(
          fill(t('{name} takes a number, such as 3 or 2.5', '{name}只能填数字，例如 3 或 2.5'), {
            name: field?.name ?? '',
          }),
        ),
      )
    cancel.current = false
  }
  return (
    <input
      aria-label={label}
      inputMode={field?.type === 'number' ? 'decimal' : undefined}
      value={draft ?? value}
      placeholder={inherited}
      maxLength={MAX_VALUE}
      onFocus={() => setDraft(value)}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={save}
      onKeyDown={(event) => {
        if (event.key === 'Escape') cancel.current = true
        if (event.key === 'Enter' || event.key === 'Escape') event.currentTarget.blur()
      }}
      className={cn(CELL, field?.type === 'number' && 'tabular-nums')}
      style={{ width }}
    />
  )
}

function ColumnPicker({
  content,
  fields,
  onChange,
}: {
  content: GanttContent
  fields: Field[]
  onChange: (content: GanttContent) => void
}) {
  const t = useT()
  const queryClient = useQueryClient()
  // A field made after an await joins the plan as it is then, not as it was when asked.
  const latest = useRef(content)
  useEffect(() => {
    latest.current = content
  }, [content])
  // The list of fields, or one of the two ways to add one in its place.
  const [view, setView] = useState<'list' | 'new' | 'tracker'>('list')
  const columns = content.columns ?? []
  const full = columns.length >= MAX_COLUMNS
  // `active`: the form that asked is still open, so it may go back to the list.
  const show = (created: Field, active: boolean) => {
    storeField(queryClient, created)
    onChange(toggleColumn(latest.current, created.id))
    if (active) setView('list')
  }

  return (
    <Popover onOpenChange={(open) => !open && setView('list')}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={t('Columns', '列')}
          title={t('Show a field as a column', '将字段显示为列')}
          className="text-muted-foreground hover:text-foreground hover:bg-accent flex shrink-0 items-center justify-center"
          style={{ width: ADD_COLUMN_WIDTH }}
        >
          <Plus className="size-3.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="start"
        collisionPadding={8}
        className="max-h-(--radix-popover-content-available-height) w-64 overflow-y-auto p-2"
      >
        <div className="flex flex-col gap-1 text-[13px]">
          <div className="flex items-center justify-between px-2 py-1">
            <span className="font-semibold">{t('Columns', '列')}</span>
            <span className="text-muted-foreground text-[12px] tabular-nums">
              {columns.length} / {MAX_COLUMNS}
            </span>
          </div>
          {view === 'list' && (
            <>
              <div role="group" aria-label={t('Fields', '字段')} className="flex flex-col">
                {fields
                  .filter((f) => !f.archived)
                  .map((f) => {
                    const shown = columns.includes(f.id)
                    return (
                      <button
                        key={f.id}
                        type="button"
                        aria-pressed={shown}
                        disabled={!shown && full}
                        onClick={() => onChange(toggleColumn(content, f.id))}
                        className="hover:bg-accent flex items-center gap-2 rounded-[4px] px-2 py-1 text-left disabled:opacity-50"
                      >
                        <Check className={cn('size-3.5 shrink-0', !shown && 'invisible')} />
                        <span className="min-w-0 flex-1 truncate">{f.name}</span>
                        {f.kind === 'tracker' && (
                          <span className="text-muted-foreground shrink-0 text-[11px]">
                            {sourceName(f.source ?? '')}
                          </span>
                        )}
                      </button>
                    )
                  })}
              </div>
              <div className="grid grid-cols-2 gap-1 border-t pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={full}
                  onClick={() => setView('new')}
                >
                  <Plus className="size-3.5" />
                  {t('New field', '新建字段')}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={full}
                  onClick={() => setView('tracker')}
                >
                  <Plus className="size-3.5" />
                  {t('From tracker', '来自跟踪器')}
                </Button>
              </div>
            </>
          )}
          {view === 'new' && <NewField full={full} onCancel={() => setView('list')} onAdd={show} />}
          {view === 'tracker' && (
            <FromTracker
              added={fields.filter((f) => f.kind === 'tracker' && !f.archived)}
              full={full}
              onBack={() => setView('list')}
              onAdd={(created, active) => {
                show(created, active)
                // Cached tasks have not read the new field yet: read them again now.
                void queryClient.invalidateQueries({ queryKey: ['refresh'] })
              }}
            />
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}

/** False once the component is gone, so a late answer does not move a form opened after it. */
function useAlive() {
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  return alive
}

/** A field of your own: a name, a type, and options for a list. */
function NewField({
  full,
  onCancel,
  onAdd,
}: {
  full: boolean
  onCancel: () => void
  onAdd: (field: Field, active: boolean) => void
}) {
  const t = useT()
  const alive = useAlive()
  const [name, setName] = useState('')
  const [type, setType] = useState<FieldType>('text')
  const [options, setOptions] = useState('')
  const [saving, setSaving] = useState(false)
  const choices = splitOptions(options)
  const ready = Boolean(name.trim()) && !saving && !full && (type !== 'list' || choices.length > 0)
  const create = async (event: FormEvent) => {
    event.preventDefault()
    if (!ready) return
    setSaving(true)
    try {
      const created = await addField(name.trim(), type, type === 'list' ? choices : [])
      onAdd(created, alive.current)
    } catch (error) {
      toastError(error as Error)
    } finally {
      setSaving(false)
    }
  }
  return (
    <form onSubmit={create} className="flex flex-col gap-2 border-t px-1 pt-2">
      <Input
        autoFocus
        aria-label={t('Name of the new field', '新字段的名称')}
        placeholder={t('Name, e.g. Quarter', '名称，例如：季度')}
        maxLength={40}
        value={name}
        onChange={(event) => setName(event.target.value)}
        className="h-8"
      />
      <ToggleGroup
        type="single"
        size="sm"
        variant="outline"
        aria-label={t('Type of the new field', '新字段的类型')}
        value={type}
        onValueChange={(next) => next && setType(next as FieldType)}
        className="w-full"
      >
        <ToggleGroupItem value="text" className="flex-1">
          {t('Text', '文本')}
        </ToggleGroupItem>
        <ToggleGroupItem value="number" className="flex-1">
          {t('Number', '数字')}
        </ToggleGroupItem>
        <ToggleGroupItem value="list" className="flex-1">
          {t('List', '列表')}
        </ToggleGroupItem>
      </ToggleGroup>
      {type === 'list' && (
        <Input
          aria-label={t('Options of the new field', '新字段的选项')}
          placeholder={t('Options, e.g. Q1, Q2, Q3', '选项，用逗号分隔，例如：Q1, Q2, Q3')}
          value={options}
          onChange={(event) => setOptions(event.target.value)}
          className="h-8"
        />
      )}
      <div className="flex justify-end gap-1">
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          {t('Cancel', '取消')}
        </Button>
        <Button type="submit" size="sm" disabled={!ready}>
          {t('Add', '添加')}
        </Button>
      </div>
    </form>
  )
}

/** A field of a connected tracker as a column: pick the tracker, find the field by name. */
function FromTracker({
  added,
  full,
  onBack,
  onAdd,
}: {
  /** Tracker fields the workspace already has: offered no more. */
  added: Field[]
  full: boolean
  onBack: () => void
  onAdd: (field: Field, active: boolean) => void
}) {
  const alive = useAlive()
  const t = useT()
  const [source, setSource] = useState('')
  const [query, setQuery] = useState('')
  const sources = useQuery({ queryKey: ['field-sources'], queryFn: listFieldSources })
  const picked = source || sources.data?.[0]?.id || ''
  const found = useQuery({
    queryKey: ['tracker-fields', picked, query.trim()],
    queryFn: () => findTrackerFields(picked, query.trim()),
    enabled: Boolean(picked),
  })
  const add = async (id: string) => {
    try {
      const created = await addTrackerField(picked, id)
      onAdd(created, alive.current)
    } catch (error) {
      toastError(error as Error)
    }
  }
  return (
    <div
      role="group"
      aria-label={t('From tracker', '来自跟踪器')}
      className="flex flex-col gap-2 border-t px-1 pt-2"
    >
      {(sources.data?.length ?? 0) > 1 && (
        <div className="relative">
          <select
            aria-label={t('Tracker', '跟踪器')}
            value={picked}
            onChange={(event) => setSource(event.target.value)}
            className="bg-card text-foreground h-8 w-full appearance-none rounded-md border pr-7 pl-2"
          >
            {sources.data!.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <ChevronDown
            aria-hidden
            className="text-muted-foreground pointer-events-none absolute top-1/2 right-2 size-3.5 -translate-y-1/2"
          />
        </div>
      )}
      <Input
        autoFocus
        aria-label={t('Find a tracker field', '查找跟踪器字段')}
        placeholder={
          sources.data?.length === 1
            ? t('Find a field in {name}', '在{name}中查找字段').replace(
                '{name}',
                sources.data[0].name,
              )
            : t('Find a field', '查找字段')
        }
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        className="h-8"
      />
      <div className="-mx-1 flex max-h-56 flex-col overflow-y-auto">
        {found.data?.map((f) => {
          const have = added.some((a) => a.source === picked && a.tracker_field === f.id)
          return (
            <button
              key={f.id}
              type="button"
              disabled={have || full}
              onClick={() => void add(f.id)}
              className="hover:bg-accent flex flex-col rounded-[4px] px-2 py-1 text-left disabled:opacity-50"
            >
              <span className="truncate">{f.name}</span>
              <span className="text-muted-foreground truncate text-[11px]">
                {have
                  ? t('Already a field', '已是字段')
                  : `${f.type} · ${f.id}${
                      !have && f.project
                        ? ' · ' + t('project {name}', '项目 {name}').replace('{name}', f.project)
                        : ''
                    }`}
              </span>
            </button>
          )
        })}
        {found.data?.length === 0 && (
          <p className="text-muted-foreground px-2 py-1 text-[12px]">
            {t('No field matches.', '没有匹配的字段。')}
          </p>
        )}
      </div>
      <div className="flex justify-start">
        <Button type="button" size="sm" variant="ghost" onClick={onBack}>
          {t('Back', '返回')}
        </Button>
      </div>
    </div>
  )
}
