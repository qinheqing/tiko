import { useMutation, useQuery } from '@tanstack/react-query'
import {
  AlarmClock,
  Code,
  Frame,
  Hand,
  ImagePlus,
  LayoutTemplate,
  MousePointer2,
  Shapes,
  Sticker,
  StickyNote,
  TicketPlus,
  Type,
  type LucideIcon,
} from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { getCalDav } from '@/api/caldav'
import { getTracker } from '@/api/settings'
import { searchTasks, type Task } from '@/api/tasks'
import { CalDavPicker } from '@/canvas/CalDavPicker'
import { useImagePicker } from '@/canvas/ImagePicker'
import { StickerPicker } from '@/canvas/StickerPicker'
import type { StickerChoice } from '@/canvas/stickers'
import { SHAPES, shapePath, type ShapeKind } from '@/canvas/shapes'
import {
  errorMessage,
  hasRange,
  MAX_REFS,
  REF_RE,
  resolveAll,
  splitRefs,
  type Resolved,
} from '@/canvas/refs'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { t, useT } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { ModulePicker } from '@/modules/ModulePicker'
import { MODULES } from '@/modules/registry'
import { useCommands } from '@/search/commands'
import { JqlInput, keepOpenWhileSuggesting, useJqlCount } from '@/canvas/JqlInput'
import { keepOpenWhileAsking } from '@/canvas/prefixQuestion'
import { SHORTCUTS, useShortcut, withShortcut } from '@/lib/shortcuts'
import { useAutoTour } from '@/onboarding/start'
import { readRecentInputs, rememberInput } from '@/lib/recent-inputs'

export type Tool = 'select' | 'hand' | 'frame' | 'sticky' | 'text' | 'code' | 'shape' | 'timer'

const TOOLS: { tool: Exclude<Tool, 'shape'>; Icon: LucideIcon }[] = [
  { tool: 'select', Icon: MousePointer2 },
  { tool: 'hand', Icon: Hand },
  { tool: 'frame', Icon: Frame },
  { tool: 'sticky', Icon: StickyNote },
  { tool: 'text', Icon: Type },
  { tool: 'code', Icon: Code },
  { tool: 'timer', Icon: AlarmClock },
]

// Tools that place an element; the palette offers them as "Add …".
const PLACE_COMMANDS = [
  { tool: 'sticky', title: ['Add sticky note', '添加便签'], Icon: StickyNote },
  { tool: 'text', title: ['Add text', '添加文本'], Icon: Type },
  { tool: 'code', title: ['Add code', '添加代码'], Icon: Code },
  { tool: 'frame', title: ['Add frame', '添加框架'], Icon: Frame },
  { tool: 'timer', title: ['Add reminder', '添加提醒'], Icon: AlarmClock },
] as const

// Input with a JQL operator that is not just keys and links is a query; a lone typo stays a key.
const JQL_OPERATOR = /[=~<>!]|\b(in|is|was|changed)\b/i

export function isJql(input: string) {
  const refs = splitRefs(input)
  return JQL_OPERATOR.test(input) && !refs.every((ref) => REF_RE.test(ref))
}

const WHAT_YOU_CAN_ADD = 'https://docs.tiko.run/what-you-can-add/'

// How many matches a count reads before it stops counting: the server's MAX_SEARCH.
const COUNTED = 100

// A saved Linear view adds its issues the way a query does.
const LINEAR_VIEW = /^https?:\/\/linear\.app\/[\w-]+\/view\/\S+$/i

function matchCount(total: number | null, estimated: boolean, more: boolean) {
  if (total === null) {
    return more
      ? t(
          'More than {n} tasks match, the first {m} are added.',
          '匹配的任务超过 {n} 个，将添加前 {m} 个。',
        )
          .replace('{n}', String(COUNTED))
          .replace('{m}', String(MAX_REFS))
      : ''
  }
  const tasks = estimated
    ? t('About {n} tasks match', '约 {n} 个任务匹配').replace('{n}', String(total))
    : total === 1
      ? t('1 task matches', '1 个任务匹配')
      : t('{n} tasks match', '{n} 个任务匹配').replace('{n}', String(total))
  return (
    tasks +
    (total > MAX_REFS
      ? t(', the first {m} are added', '，将添加前 {m} 个').replace('{m}', String(MAX_REFS))
      : '') +
    t('.', '。')
  )
}

function isQuery(input: string, source?: string) {
  return isJql(input) || (source === 'linear' && LINEAR_VIEW.test(input.trim()))
}

async function addFromInput({
  input,
  source,
}: {
  input: string
  source?: string
}): Promise<Resolved> {
  if (!isQuery(input, source)) return resolveAll(splitRefs(input))
  const { tasks, total, estimated, more } = await searchTasks(input.trim(), MAX_REFS, source)
  return { tasks, failed: [], total, estimated, more }
}

/** Takes keys, links or a JQL query; keys that fail stay in the field with their errors. */
export function AddCardForm({
  onAdd,
  onDone,
  source,
  placeholder = 'DEMO-1, DEMO-2',
  listBelow,
}: {
  onAdd: (tasks: Task[]) => void
  onDone: () => void
  /** The tracker a query goes to, when not the instance's. */
  source?: string
  placeholder?: string
  /** Suggestions open under the field, for a form that opens downwards. */
  listBelow?: boolean
}) {
  const t = useT()
  const [input, setInput] = useState('')
  const [recent, setRecent] = useState(() => readRecentInputs(source))
  const resolve = useMutation({
    mutationFn: addFromInput,
    onSuccess: ({ tasks, failed, total, more }, sent) => {
      if (tasks.length > 0) {
        onAdd(tasks)
        rememberInput(sent.input, sent.source)
        setRecent(readRecentInputs(source))
      }
      // A query that found nothing or more than fits stays open to be narrowed.
      const narrow = tasks.length === 0 || more || (total ?? 0) > tasks.length
      if (total !== undefined && narrow) return
      if (failed.length === 0) onDone()
      else setInput(failed.map((f) => f.ref).join(', '))
    },
  })
  const jql = isQuery(input, source)
  const count = useJqlCount(input, jql && !resolve.isPending, source)
  const keys = jql ? 0 : splitRefs(input).length
  const tooMany = keys > MAX_REFS

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (input.trim() && !tooMany) resolve.mutate({ input, source })
  }

  const found = resolve.data?.total
  const added = resolve.data?.tasks.length ?? 0
  const errors = tooMany
    ? [
        t('Up to {n} cards at a time.', '一次最多添加 {n} 张卡片。').replace(
          '{n}',
          String(MAX_REFS),
        ),
      ]
    : resolve.isError
      ? [errorMessage(resolve.error)]
      : found === 0
        ? [t('No tasks match this query.', '没有任务匹配此查询。')]
        : resolve.data?.more && found == null
          ? [
              t(
                'Added {n}; more match. Narrow the query to add the rest.',
                '已添加 {n} 个，还有更多匹配结果。请缩小查询范围以添加其余任务。',
              ).replace('{n}', String(added)),
            ]
          : found != null && found > added
            ? [
                resolve.data?.estimated
                  ? t(
                      'Added {a} of about {b}. Narrow the query to add the rest.',
                      '已添加 {a} 个，共约 {b} 个。请缩小查询范围以添加其余任务。',
                    )
                      .replace('{a}', String(added))
                      .replace('{b}', String(found))
                  : t(
                      'Added {a} of {b}. Narrow the query to add the rest.',
                      '已添加 {a} 个，共 {b} 个。请缩小查询范围以添加其余任务。',
                    )
                      .replace('{a}', String(added))
                      .replace('{b}', String(found)),
              ]
            : (resolve.data?.failed.map((f) => `${f.ref}: ${f.message}`) ?? [])

  return (
    <form onSubmit={submit} className="flex flex-col gap-1.5">
      <label htmlFor="card-ref" className="sr-only">
        {t('Issue keys, links or JQL', '任务键、链接或 JQL')}
      </label>
      <JqlInput
        id="card-ref"
        value={input}
        onValueChange={setInput}
        recent={recent}
        onPickRecent={(picked) => {
          setInput(picked)
          resolve.mutate({ input: picked, source })
        }}
        source={source}
        placeholder={placeholder}
        listBelow={listBelow}
        autoComplete="off"
        spellCheck={false}
        autoFocus
        disabled={resolve.isPending}
      />
      {errors.length > 0 ? (
        <ul role="alert" className="text-destructive text-[13px]">
          {errors.map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      ) : (
        <p
          className={cn(
            'text-[13px]',
            count.isError ? 'text-destructive' : 'text-muted-foreground',
          )}
        >
          {!jql ? (
            hasRange(input) ? (
              t('{n} {cards} from the range.', '范围内的 {n} {cards2}。')
                .replace('{n}', String(keys))
                .replace('{cards}', keys === 1 ? 'card' : 'cards')
                .replace('{cards2}', t('cards', '张卡片'))
            ) : (
              <>
                {t('Keys, links or a query. ', '任务键、链接或查询。')}{' '}
                <a
                  href={WHAT_YOU_CAN_ADD}
                  target="_blank"
                  rel="noreferrer"
                  className="text-primary underline-offset-2 hover:underline"
                >
                  {t('What you can add', '可添加的内容')}
                </a>
              </>
            )
          ) : count.isError ? (
            errorMessage(count.error)
          ) : count.data !== undefined ? (
            matchCount(count.data.total, count.data.estimated, count.data.more) ||
            t('Query, up to {n} tasks.', '查询，最多 {n} 个任务。').replace('{n}', String(MAX_REFS))
          ) : (
            `${source === 'linear' ? t('Query', '查询') : t('JQL query', 'JQL 查询')}${t(', up to {n} tasks.', '，最多 {n} 个任务。').replace('{n}', String(MAX_REFS))}`
          )}
        </p>
      )}
    </form>
  )
}

type CardTab = 'keys' | 'linear' | 'caldav'

/** The card form, with a tab for a Linear query and for CalDAV lists once the person has connected them. */
export function CardSources({
  onAdd,
  onDone,
  listBelow,
}: {
  onAdd: (tasks: Task[]) => void
  onDone: () => void
  listBelow?: boolean
}) {
  const t = useT()
  const caldav = useQuery({ queryKey: ['caldav'], queryFn: getCalDav })
  const tracker = useQuery({ queryKey: ['tracker'], queryFn: getTracker })
  const [tab, setTab] = useState<CardTab>('keys')
  const tabs: [CardTab, string][] = [
    ['keys', t('Keys and queries', '任务键与查询')],
    ...(tracker.data?.tokens.linear === 'set' ? [['linear', 'Linear'] as [CardTab, string]] : []),
    ...(caldav.data?.state === 'set' ? [['caldav', 'CalDAV'] as [CardTab, string]] : []),
  ]
  if (tabs.length === 1) return <AddCardForm onAdd={onAdd} onDone={onDone} listBelow={listBelow} />
  const picker = (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      value={tab}
      onValueChange={(value) => value && setTab(value as CardTab)}
      aria-label={t('Add cards from', '添加卡片来源')}
    >
      {tabs.map(([value, label]) => (
        <ToggleGroupItem key={value} value={value} className="px-3 text-[13px]">
          {label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
  const form =
    tab === 'caldav' ? (
      <CalDavPicker onAdd={onAdd} onDone={onDone} />
    ) : tab === 'linear' ? (
      <AddCardForm
        key="linear"
        onAdd={onAdd}
        onDone={onDone}
        source="linear"
        placeholder="team = ENG AND cycle in openSprints()"
        listBelow={listBelow}
      />
    ) : (
      <AddCardForm key="keys" onAdd={onAdd} onDone={onDone} listBelow={listBelow} />
    )
  return (
    <div className="flex flex-col gap-2">
      {/* A list that opens above the field would cover tabs placed there (#427). */}
      {listBelow ? picker : form}
      {listBelow ? form : picker}
    </div>
  )
}

type Props = {
  tool: Tool
  onTool: (tool: Tool) => void
  /** Picks a shape and switches to the shape tool. */
  onShape: (kind: ShapeKind) => void
  onAddCards: (tasks: Task[]) => void
  onAddModule: (kind: string) => void
  /** Pictures picked from the device, placed in the middle of the view. */
  onImages: (files: File[]) => void
  /** A sticker picked in the panel, placed in the middle of the view. */
  onSticker: (choice: StickerChoice) => void
}

const ICON = { width: 20, height: 14 }

function ShapeIcon({ kind }: { kind: ShapeKind }) {
  return (
    <svg aria-hidden className="overflow-visible" {...ICON}>
      <path
        d={shapePath(kind, ICON.width, ICON.height)}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function Toolbar({
  tool,
  onTool,
  onShape,
  onAddCards,
  onAddModule,
  onImages,
  onSticker,
}: Props) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const { input: imagePicker, open: pickImages } = useImagePicker(onImages)
  const [shapesOpen, setShapesOpen] = useState(false)
  const [stickersOpen, setStickersOpen] = useState(false)
  const [modulesOpen, setModulesOpen] = useState(false)
  // The toolbar is on screen only on a board the person can edit, where the tour may start.
  useAutoTour()

  useShortcut('select', () => onTool('select'))
  useShortcut('hand', () => onTool('hand'))
  useShortcut('frame', () => onTool('frame'))
  useShortcut('sticky', () => onTool('sticky'))
  useShortcut('text', () => onTool('text'))
  useShortcut('code', () => onTool('code'))
  useShortcut('shape', () => setShapesOpen(true))
  useShortcut('timer', () => onTool('timer'))
  useShortcut('image', pickImages)
  useShortcut('sticker', () => setStickersOpen(true))
  useShortcut('card', () => setOpen(true))
  useShortcut('module', () => setModulesOpen(true))
  useCommands([
    ...PLACE_COMMANDS.map(({ tool: value, title, Icon }) => ({
      id: `tool:${value}`,
      title: t(title[0], title[1]),
      group: 'Commands' as const,
      Icon,
      shortcut: value,
      run: () => onTool(value),
    })),
    ...SHAPES.map(({ kind, name }) => ({
      id: `shape:${kind}`,
      title: t('Add {n}', '添加{n}').replace('{n}', name.toLowerCase()),
      group: 'Commands' as const,
      Icon: Shapes,
      keywords: 'shape',
      run: () => onShape(kind),
    })),
    {
      id: 'tool:image',
      title: t('Add image', '添加图片'),
      group: 'Commands',
      Icon: ImagePlus,
      shortcut: 'image',
      keywords: 'picture screenshot photo gif upload',
      run: pickImages,
    },
    {
      id: 'tool:sticker',
      title: t('Add sticker', '添加贴纸'),
      group: 'Commands',
      Icon: Sticker,
      shortcut: 'sticker',
      keywords: 'emoji gif animated',
      run: () => setStickersOpen(true),
    },
    {
      id: 'tool:card',
      title: t('Add task card', '添加任务卡片'),
      group: 'Commands',
      Icon: TicketPlus,
      shortcut: 'card',
      keywords: 'task issue key jql jira github',
      run: () => setOpen(true),
    },
    {
      id: 'tool:module',
      title: t('Add module', '添加模块'),
      group: 'Commands',
      Icon: LayoutTemplate,
      shortcut: 'module',
      run: () => setModulesOpen(true),
    },
    ...MODULES.map((def) => ({
      id: `module:${def.kind}`,
      title: t('Add {n}', '添加{n}').replace('{n}', def.name),
      group: 'Commands' as const,
      Icon: def.Icon,
      keywords: 'module',
      run: () => onAddModule(def.kind),
    })),
  ])

  return (
    <div className="bg-card absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-0.5 rounded-lg border p-1 shadow-md">
      {TOOLS.map(({ tool: value, Icon }) => (
        <Button
          key={value}
          variant={tool === value ? 'secondary' : 'ghost'}
          size="icon"
          aria-label={SHORTCUTS[value].label}
          aria-pressed={tool === value}
          title={withShortcut(value)}
          data-tour={value === 'timer' ? 'tool-timer' : undefined}
          onClick={() => onTool(value)}
        >
          <Icon className="size-[18px]" strokeWidth={1.75} />
        </Button>
      ))}
      <Popover open={shapesOpen} onOpenChange={setShapesOpen}>
        <PopoverTrigger asChild>
          <Button
            variant={shapesOpen || tool === 'shape' ? 'secondary' : 'ghost'}
            size="icon"
            aria-label={SHORTCUTS.shape.label}
            aria-pressed={tool === 'shape'}
            title={withShortcut('shape')}
          >
            <Shapes className="size-[18px]" strokeWidth={1.75} />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          side="top"
          sideOffset={10}
          className="grid w-auto grid-cols-4 gap-0.5 p-1"
          // Focus goes to the gallery, not its first shape: opened with a key, that shape would look picked.
          onOpenAutoFocus={(event) => {
            event.preventDefault()
            ;(event.currentTarget as HTMLElement).focus()
          }}
        >
          {SHAPES.map(({ kind, name }) => (
            <Button
              key={kind}
              variant="ghost"
              size="icon"
              aria-label={name}
              title={name}
              onClick={() => {
                onShape(kind)
                setShapesOpen(false)
              }}
            >
              <ShapeIcon kind={kind} />
            </Button>
          ))}
        </PopoverContent>
      </Popover>
      <Button
        variant="ghost"
        size="icon"
        aria-label={SHORTCUTS.image.label}
        title={withShortcut('image')}
        onClick={pickImages}
      >
        <ImagePlus className="size-[18px]" strokeWidth={1.75} />
      </Button>
      {imagePicker}
      <StickerPicker open={stickersOpen} onOpenChange={setStickersOpen} onPick={onSticker} />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant={open ? 'secondary' : 'ghost'}
            size="icon"
            aria-label={SHORTCUTS.card.label}
            title={withShortcut('card')}
            data-tour="tool-card"
          >
            <TicketPlus className="size-[18px]" strokeWidth={1.75} />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          side="top"
          sideOffset={10}
          className="w-96 p-2"
          onEscapeKeyDown={keepOpenWhileSuggesting}
          onInteractOutside={keepOpenWhileAsking}
        >
          <CardSources onAdd={onAddCards} onDone={() => setOpen(false)} />
        </PopoverContent>
      </Popover>
      <Popover open={modulesOpen} onOpenChange={setModulesOpen}>
        <PopoverTrigger asChild>
          <Button
            variant={modulesOpen ? 'secondary' : 'ghost'}
            size="icon"
            aria-label={SHORTCUTS.module.label}
            title={withShortcut('module')}
            data-tour="tool-module"
          >
            <LayoutTemplate className="size-[18px]" strokeWidth={1.75} />
          </Button>
        </PopoverTrigger>
        <PopoverContent side="top" sideOffset={10} className="w-80 p-1">
          <ModulePicker
            onPick={(kind) => {
              onAddModule(kind)
              setModulesOpen(false)
            }}
          />
        </PopoverContent>
      </Popover>
    </div>
  )
}
