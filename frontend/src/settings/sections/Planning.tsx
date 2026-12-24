import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Archive, ArchiveRestore, CalendarRange, Plus, X } from 'lucide-react'
import { useRef, useState, type CSSProperties, type FormEvent } from 'react'
import type { Me } from '@/api/auth'
import {
  addField,
  addPerson,
  addStageType,
  addTimeOff,
  changeField,
  changePerson,
  changeStageType,
  dropView,
  freeHue,
  HUES,
  parseTeams,
  PLANNING_KEY,
  removeTimeOff,
  removeView,
  setDaysOff,
  setPlanning,
  storeField,
  storePerson,
  storeStageType,
  usePlanningQuery,
  type Field,
  type Hue,
  type Planning as PlanningData,
  type Person,
  type SavedView,
  type StageType,
} from '@/api/planning'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { formatDate, parseDay } from '@/modules/gantt/timeline'
import { offDates } from '@/modules/gantt/timeoff'
import { cn } from '@/lib/utils'
import { splitOptions } from '@/modules/gantt/fields'
import { toastError } from '@/lib/toast'
import { ImportPeople } from '@/settings/sections/ImportPeople'
import { stageColors } from '@/planning/colors'
import { Group, SectionHeader } from '@/settings/sections/Section'
import { Workload } from '@/settings/sections/Workload'
import { useT } from '@/lib/i18n'

export function Planning({ me }: { me: Me }) {
  const t = useT()
  const queryClient = useQueryClient()
  const planning = usePlanningQuery()
  const admin = me.role === 'admin'
  const toggle = useMutation({
    mutationFn: setPlanning,
    onSuccess: (saved) => queryClient.setQueryData(PLANNING_KEY, saved),
    onError: toastError,
  })
  const enabled = planning.data?.enabled ?? false
  return (
    <div className="flex flex-col gap-5">
      <SectionHeader
        title={t('Planning', '排期')}
        description={t(
          'Stages and people for the Gantt, shared by every board on this tiko.',
          '供甘特图使用的阶段与成员，此 tiko 的所有画板共用。',
        )}
      />
      <Group title={t('Planning mode', '排期模式')}>
        <div className="flex items-center justify-between gap-4">
          <Label htmlFor="planning-mode">
            {t('Cut Gantt rows into stages', '将甘特图行按阶段拆分')}
          </Label>
          <Switch
            id="planning-mode"
            checked={enabled}
            disabled={!planning.data || !admin || toggle.isPending}
            onCheckedChange={(on) => toggle.mutate(on)}
          />
        </div>
        <p className="text-muted-foreground text-[13px]">
          {admin
            ? t(
                'Off by default. Switching it off keeps every stage; the Gantt shows one bar per task until it is on again.',
                '默认关闭。关闭会保留所有阶段；重新开启前，甘特图中每个任务只显示一条进度条。',
              )
            : t('Only an admin can switch Planning on or off.', '只有管理员能开启或关闭排期。')}
        </p>
      </Group>
      {enabled && planning.data && <StageTypes types={planning.data.types} />}
      {enabled && planning.data && (
        <People people={planning.data.people} types={planning.data.types} admin={admin} />
      )}
      {enabled && planning.data && <Fields fields={planning.data.fields} />}
      {enabled && planning.data && <Views views={planning.data.views} />}
      {enabled && planning.data && <DaysOff dates={planning.data.daysOff} />}
    </div>
  )
}

function StageTypes({ types }: { types: StageType[] }) {
  const tr = useT()
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const replace = (saved: StageType) => storeStageType(queryClient, saved)
  const change = useMutation({
    mutationFn: ({ id, ...rest }: { id: string; name?: string; hue?: Hue; archived?: boolean }) =>
      changeStageType(id, rest),
    onSuccess: replace,
    onError: toastError,
  })
  const add = useMutation({
    mutationFn: addStageType,
    onSuccess: (saved) => {
      replace(saved)
      setName('')
    },
    onError: toastError,
  })
  const active = types.filter((t) => !t.archived)
  const archived = types.filter((t) => t.archived)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (name.trim()) add.mutate({ name: name.trim(), hue: freeHue(types) })
  }
  return (
    <Group title={tr('Stage types', '阶段类型')}>
      <ul className="flex flex-col gap-2">
        {active.map((t) => (
          <li key={t.id} className="flex items-center gap-2">
            <Draft
              label={tr('Name of {name}', '{name} 的名称').replace('{name}', t.name)}
              value={t.name}
              maxLength={40}
              required
              onSave={(next) => change.mutate({ id: t.id, name: next })}
              className="font-medium"
              style={stageColors(t.hue)}
            />
            <div
              role="group"
              aria-label={tr('Color of {name}', '{name} 的颜色').replace('{name}', t.name)}
              className="flex gap-1"
            >
              {HUES.map((hue) => (
                <button
                  key={hue}
                  type="button"
                  aria-label={tr('Hue {hue}', '色相 {hue}').replace('{hue}', String(hue))}
                  aria-pressed={t.hue === hue}
                  onClick={() => change.mutate({ id: t.id, hue })}
                  className={cn(
                    'size-4 rounded-full',
                    t.hue === hue && 'ring-primary ring-2 ring-offset-1',
                  )}
                  style={{
                    background: stageColors(hue).background,
                    boxShadow: stageColors(hue).boxShadow,
                  }}
                />
              ))}
            </div>
            <Button
              size="icon"
              variant="ghost"
              aria-label={tr('Archive {name}', '归档 {name}').replace('{name}', t.name)}
              title={tr(
                'Archive: stages keep it, new stages cannot pick it',
                '归档：已有阶段保留，新阶段不能再选择',
              )}
              onClick={() => change.mutate({ id: t.id, archived: true })}
            >
              <Archive className="size-4" />
            </Button>
          </li>
        ))}
      </ul>
      <form onSubmit={submit} className="flex gap-2">
        <Input
          aria-label={tr('New stage type', '新阶段类型')}
          placeholder={tr('New type, e.g. Testing', '新类型，例如 Testing')}
          maxLength={40}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <Button type="submit" variant="outline" disabled={!name.trim() || add.isPending}>
          {tr('Add', '添加')}
        </Button>
      </form>
      {archived.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className="text-muted-foreground text-[12px]">{tr('Archived', '已归档')}</span>
          {archived.map((t) => (
            <div key={t.id} className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">{t.name}</span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => change.mutate({ id: t.id, archived: false })}
              >
                <ArchiveRestore className="size-4" />
                {tr('Restore', '恢复')}
              </Button>
            </div>
          ))}
        </div>
      )}
    </Group>
  )
}

const SOURCES = (t: (en: string, zh: string) => string) =>
  ({
    manual: t('Added by hand', '手动添加'),
    tracker: t('Tracker assignee', '跟踪器经办人'),
  }) satisfies Record<Person['source'], string>

function People({
  people,
  types,
  admin,
}: {
  people: Person[]
  types: StageType[]
  admin: boolean
}) {
  const t = useT()
  const queryClient = useQueryClient()
  const [open, setOpen] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [teams, setTeams] = useState('')
  const replace = (saved: Person) => storePerson(queryClient, saved)
  const change = useMutation({
    mutationFn: ({
      id,
      ...rest
    }: {
      id: string
      name?: string
      teams?: string[]
      archived?: boolean
    }) => changePerson(id, rest),
    onSuccess: replace,
    onError: toastError,
  })
  const add = useMutation({
    mutationFn: addPerson,
    onSuccess: (saved) => {
      replace(saved)
      setName('')
      setTeams('')
    },
    onError: toastError,
  })
  const active = people.filter((p) => !p.archived)
  const archived = people.filter((p) => p.archived)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (name.trim()) add.mutate({ name: name.trim(), teams: parseTeams(teams) })
  }
  return (
    <Group title={t('People', '成员')}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-muted-foreground text-[13px]">
          {t(
            'Who stages are planned for. Most of them never sign in; accounts are a list of their own.',
            '为哪些人安排阶段。他们大多从不登录；账户是单独的一份名单。',
          )}
        </p>
        <ImportPeople admin={admin} />
      </div>
      {active.length > 0 && (
        <ul className="flex flex-col gap-2">
          {active.map((p) => (
            <li key={p.id} className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                {p.from_hook ? (
                  // The webhook owns name and teams: they change where it sends them from.
                  <div
                    className="flex min-w-0 flex-1 items-center gap-2 px-2.5"
                    title={t(
                      'Change the name and teams where the webhook {name} sends them from',
                      '姓名和团队请在 Webhook {name} 的发送方修改',
                    ).replace('{name}', p.from_hook)}
                  >
                    <span className="truncate font-medium">{p.name}</span>
                    <span className="text-muted-foreground truncate text-[13px]">
                      {p.teams.join(', ')}
                    </span>
                  </div>
                ) : (
                  <>
                    <Draft
                      label={t('Name of {name}', '{name} 的名称').replace('{name}', p.name)}
                      value={p.name}
                      maxLength={80}
                      required
                      onSave={(next) => change.mutate({ id: p.id, name: next })}
                      className="font-medium"
                    />
                    <Draft
                      label={t('Teams of {name}', '{name} 的团队').replace('{name}', p.name)}
                      placeholder={t('Teams', '团队')}
                      value={p.teams.join(', ')}
                      onSave={(next) => change.mutate({ id: p.id, teams: parseTeams(next) })}
                    />
                  </>
                )}
                <span className="text-muted-foreground w-24 shrink-0 truncate text-[12px]">
                  {p.from_hook
                    ? t('From {name}', '来自 {name}').replace('{name}', p.from_hook)
                    : SOURCES(t)[p.source]}
                </span>
                <Button
                  size="icon"
                  variant={open === p.id ? 'secondary' : 'ghost'}
                  aria-label={t('Workload of {name}', '{name} 的工作量').replace('{name}', p.name)}
                  aria-expanded={open === p.id}
                  title={t(
                    'Stages on every board over the next twelve weeks',
                    '未来十二周内所有画板上的阶段',
                  )}
                  onClick={() => setOpen(open === p.id ? null : p.id)}
                >
                  <CalendarRange className="size-4" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={t('Archive {name}', '归档 {name}').replace('{name}', p.name)}
                  title={t(
                    'Archive: stages keep the name, nobody offers it again',
                    '归档：阶段保留该姓名，但不再供选择',
                  )}
                  onClick={() => change.mutate({ id: p.id, archived: true })}
                >
                  <Archive className="size-4" />
                </Button>
              </div>
              <TimeOffList person={p} />
              {open === p.id && <Workload person={p} types={types} />}
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={submit} className="flex gap-2">
        <Input
          aria-label={t('New person', '新成员')}
          placeholder={t('Name', '姓名')}
          maxLength={80}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <Input
          aria-label={t('Teams of the new person', '新成员的团队')}
          placeholder={t('Teams, e.g. Web, Core', '团队，例如 Web, Core')}
          value={teams}
          onChange={(event) => setTeams(event.target.value)}
        />
        <Button type="submit" variant="outline" disabled={!name.trim() || add.isPending}>
          {t('Add', '添加')}
        </Button>
      </form>
      {archived.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className="text-muted-foreground text-[12px]">{t('Archived', '已归档')}</span>
          {archived.map((p) => (
            <div key={p.id} className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">{p.name}</span>
              <Button
                size="sm"
                variant="ghost"
                aria-label={t('Restore {name}', '恢复 {name}').replace('{name}', p.name)}
                onClick={() => change.mutate({ id: p.id, archived: false })}
              >
                <ArchiveRestore className="size-4" />
                {t('Restore', '恢复')}
              </Button>
            </div>
          ))}
        </div>
      )}
    </Group>
  )
}

function Fields({ fields }: { fields: Field[] }) {
  const t = useT()
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const replace = (saved: Field) => storeField(queryClient, saved)
  // The last change sent per field: an older answer arriving late must not undo a newer one.
  const sent = useRef(new Map<string, number>())
  const change = useMutation({
    mutationFn: async ({
      id,
      ...rest
    }: {
      id: string
      name?: string
      archived?: boolean
      options?: string[]
    }) => {
      const turn = (sent.current.get(id) ?? 0) + 1
      sent.current.set(id, turn)
      return { turn, saved: await changeField(id, rest) }
    },
    onSuccess: ({ turn, saved }) => {
      if (sent.current.get(saved.id) === turn) replace(saved)
    },
    onError: toastError,
  })
  const add = useMutation({
    mutationFn: (name: string) => addField(name),
    onSuccess: (saved) => {
      replace(saved)
      setName('')
    },
    onError: toastError,
  })
  const active = fields.filter((f) => !f.archived)
  const archived = fields.filter((f) => f.archived)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (name.trim()) add.mutate(name.trim())
  }
  return (
    <Group title={t('Fields', '字段')}>
      <p className="text-muted-foreground text-[13px]">
        {t(
          "Columns a Gantt can show next to the task titles. A child row shows its parent's value until it gets its own.",
          '甘特图可在任务标题旁显示的列。子行在有自己的值之前，显示父行的值。',
        )}
      </p>
      <ul className="flex flex-col gap-2">
        {active.map((f) => (
          <li key={f.id} className="flex items-center gap-2">
            <Draft
              label={t('Name of field {name}', '字段 {name} 的名称').replace('{name}', f.name)}
              value={f.name}
              maxLength={40}
              required
              onSave={(next) => change.mutate({ id: f.id, name: next })}
            />
            {f.type === 'list' ? (
              <Draft
                label={t('Options of field {name}', '字段 {name} 的选项').replace('{name}', f.name)}
                value={f.options.join(', ')}
                required
                onSave={(next) => {
                  const options = splitOptions(next)
                  if (options.length) change.mutate({ id: f.id, options })
                }}
              />
            ) : (
              f.type === 'number' && (
                <span className="text-muted-foreground shrink-0 px-1 text-[12px]">
                  {t('Number', '数字')}
                </span>
              )
            )}
            <Button
              size="icon"
              variant="ghost"
              aria-label={t('Archive field {name}', '归档字段 {name}').replace('{name}', f.name)}
              title={t(
                'Archive: rows keep their values, the column is offered no more',
                '归档：各行保留其值，不再提供此列',
              )}
              onClick={() => change.mutate({ id: f.id, archived: true })}
            >
              <Archive className="size-4" />
            </Button>
          </li>
        ))}
      </ul>
      <form onSubmit={submit} className="flex gap-2">
        <Input
          aria-label={t('New field', '新字段')}
          placeholder={t('New field, e.g. Quarter', '新字段，例如 Quarter')}
          maxLength={40}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <Button type="submit" variant="outline" disabled={!name.trim() || add.isPending}>
          {t('Add', '添加')}
        </Button>
      </form>
      {archived.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className="text-muted-foreground text-[12px]">{t('Archived', '已归档')}</span>
          {archived.map((f) => (
            <div key={f.id} className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">{f.name}</span>
              <Button
                size="sm"
                variant="ghost"
                aria-label={t('Restore field {name}', '恢复字段 {name}').replace('{name}', f.name)}
                onClick={() => change.mutate({ id: f.id, archived: false })}
              >
                <ArchiveRestore className="size-4" />
                {t('Restore', '恢复')}
              </Button>
            </div>
          ))}
        </div>
      )}
    </Group>
  )
}

function Views({ views }: { views: SavedView[] }) {
  const t = useT()
  const queryClient = useQueryClient()
  const remove = useMutation({
    mutationFn: async (id: string) => {
      await removeView(id)
      return id
    },
    onSuccess: (id) => dropView(queryClient, id),
    onError: toastError,
  })
  return (
    <Group title={t('Views', '视图')}>
      <p className="text-muted-foreground text-[13px]">
        {views.length
          ? t(
              'Saved sets of Gantt filters. Every Gantt lists them above its rows.',
              '保存下来的甘特图筛选条件。每个甘特图都在行上方列出它们。',
            )
          : t(
              'No views yet. Filter a Gantt and pick "Save as view".',
              '还没有视图。筛选甘特图后选择“另存为视图”。',
            )}
      </p>
      {views.length > 0 && (
        <ul className="flex flex-col gap-1">
          {views.map((view) => (
            <li key={view.id} className="flex items-center justify-between gap-2">
              <span className="truncate">{view.name}</span>
              <Button
                size="icon"
                variant="ghost"
                aria-label={t('Delete view {name}', '删除视图 {name}').replace('{name}', view.name)}
                disabled={remove.isPending}
                onClick={() => remove.mutate(view.id)}
              >
                <X className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Group>
  )
}

/** Holidays and other days nobody works: shaded and not counted on working-day Gantts. */
function DaysOff({ dates }: { dates: string[] }) {
  const t = useT()
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState('')
  const save = useMutation({
    mutationFn: (next: string[]) => setDaysOff(next),
    onSuccess: (saved) => {
      queryClient.setQueryData<PlanningData>(
        PLANNING_KEY,
        (was) => was && { ...was, daysOff: saved.dates },
      )
      void queryClient.invalidateQueries({ queryKey: ['workload'] })
      setDraft('')
    },
    onError: toastError,
  })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (draft && !dates.includes(draft)) save.mutate([...dates, draft])
  }
  return (
    <Group title={t('Days off', '休息日')}>
      <p className="text-muted-foreground text-[13px]">
        {t(
          'Holidays for everyone. A Gantt with "Working days only" shades them and leaves them out of every count.',
          '所有人的假日。开启“仅工作日”的甘特图会将其显示为阴影，并且不计入任何统计。',
        )}
      </p>
      <div className="flex flex-wrap items-center gap-1 text-[12px]">
        {dates.map((iso) => (
          <span
            key={iso}
            className="bg-muted flex items-center gap-0.5 rounded-full py-0.5 pr-0.5 pl-2 tabular-nums"
          >
            {formatDate(parseDay(iso), true)}
            <button
              type="button"
              aria-label={t('Remove day off {date}', '移除休息日 {date}').replace('{date}', iso)}
              disabled={save.isPending}
              onClick={() => save.mutate(dates.filter((d) => d !== iso))}
              className="text-muted-foreground hover:text-foreground rounded-full p-0.5"
            >
              <X className="size-3" />
            </button>
          </span>
        ))}
        {dates.length === 0 && (
          <span className="text-muted-foreground mr-1">{t('None', '无')}</span>
        )}
        <form onSubmit={submit} className="flex items-center gap-1">
          <Input
            type="date"
            aria-label={t('New day off', '新休息日')}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            className="h-7 w-36 text-[12px]"
          />
          <Button type="submit" size="xs" variant="outline" disabled={!draft || save.isPending}>
            {t('Add', '添加')}
          </Button>
        </form>
      </div>
    </Group>
  )
}

/** A person's time off as chips to remove, and a form for a new range. Dates only. */
function TimeOffList({ person }: { person: Person }) {
  const t = useT()
  const queryClient = useQueryClient()
  const [adding, setAdding] = useState(false)
  const [span, setSpan] = useState({ start: '', end: '' })
  const replace = (saved: Person) => {
    storePerson(queryClient, saved)
    // An open workload card reads time off from the server.
    void queryClient.invalidateQueries({ queryKey: ['workload', saved.id] })
  }
  const add = useMutation({
    mutationFn: () => addTimeOff(person.id, span),
    onSuccess: (saved) => {
      replace(saved)
      setAdding(false)
      setSpan({ start: '', end: '' })
    },
    onError: toastError,
  })
  const remove = useMutation({
    mutationFn: (offId: string) => removeTimeOff(person.id, offId),
    onSuccess: replace,
    onError: toastError,
  })
  const valid = Boolean(span.start && span.end) && span.end >= span.start
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (valid) add.mutate()
  }
  return (
    <div className="flex flex-wrap items-center gap-1 text-[12px]">
      <span className="text-muted-foreground mr-1">{t('Time off', '请假')}</span>
      {person.off.map((off) => (
        <span
          key={off.id}
          className="bg-muted flex items-center gap-0.5 rounded-full py-0.5 pr-0.5 pl-2 tabular-nums"
        >
          {offDates(off)}
          <button
            type="button"
            aria-label={t('Remove time off {dates} of {name}', '移除 {name} 的请假（{dates}）')
              .replace('{dates}', offDates(off))
              .replace('{name}', person.name)}
            disabled={remove.isPending}
            onClick={() => remove.mutate(off.id)}
            className="text-muted-foreground hover:text-foreground rounded-full p-0.5"
          >
            <X className="size-3" />
          </button>
        </span>
      ))}
      {person.off.length === 0 && !adding && (
        <span className="text-muted-foreground">{t('None', '无')}</span>
      )}
      {adding ? (
        <form onSubmit={submit} className="flex items-center gap-1">
          <Input
            type="date"
            aria-label={t('{name} is away from', '{name} 请假，从').replace('{name}', person.name)}
            value={span.start}
            onChange={(event) => setSpan({ ...span, start: event.target.value })}
            className="h-7 w-36 text-[12px]"
          />
          <span className="text-muted-foreground">–</span>
          <Input
            type="date"
            aria-label={t('{name} is away until', '{name} 请假，至').replace('{name}', person.name)}
            value={span.end}
            min={span.start || undefined}
            onChange={(event) => setSpan({ ...span, end: event.target.value })}
            className="h-7 w-36 text-[12px]"
          />
          <Button type="submit" size="xs" variant="outline" disabled={!valid || add.isPending}>
            {t('Add', '添加')}
          </Button>
          <Button type="button" size="xs" variant="ghost" onClick={() => setAdding(false)}>
            {t('Cancel', '取消')}
          </Button>
        </form>
      ) : (
        <Button
          size="xs"
          variant="ghost"
          aria-label={t('Add time off for {name}', '为 {name} 添加请假').replace(
            '{name}',
            person.name,
          )}
          onClick={() => setAdding(true)}
        >
          <Plus className="size-3" />
          {t('Time off', '请假')}
        </Button>
      )}
    </div>
  )
}

/** Saved on blur or Enter; shows the live value until focused, so a change by someone else lands. */
function Draft({
  label,
  value,
  onSave,
  required = false,
  className,
  ...rest
}: {
  label: string
  value: string
  onSave: (next: string) => void
  required?: boolean
  className?: string
  style?: CSSProperties
  placeholder?: string
  maxLength?: number
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const save = () => {
    const next = (draft ?? value).trim()
    setDraft(null)
    if (next !== value && (next || !required)) onSave(next)
  }
  return (
    <Input
      aria-label={label}
      value={draft ?? value}
      onFocus={() => setDraft(value)}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={save}
      onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
      className={cn('h-8 flex-1', className)}
      {...rest}
    />
  )
}
