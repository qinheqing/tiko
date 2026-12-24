import { CircleCheck, X } from 'lucide-react'
import type { ImportResult } from '@/api/boards'
import type { Task } from '@/api/tasks'
import { Button } from '@/components/ui/button'
import { openSettings, type Section } from '@/settings/store'
import { useT } from '@/lib/i18n'
import { credentialName, sourceName } from '@/sources/registry'

const KINDS: [string, string, string, string][] = [
  ['cards', 'card', 'cards', '卡片'],
  ['stickies', 'sticky', 'stickies', '便签'],
  ['shapes', 'shape', 'shapes', '形状'],
  ['texts', 'text', 'texts', '文本'],
  ['code', 'code block', 'code blocks', '代码块'],
  ['frames', 'frame', 'frames', '框架'],
  ['pictures', 'picture', 'pictures', '图片'],
  ['modules', 'Gantt', 'Gantts', '甘特图'],
  ['reminders', 'reminder', 'reminders', '提醒'],
  ['arrows', 'arrow', 'arrows', '箭头'],
]

type Translate = (en: string, zh: string) => string

const count = (t: Translate) => (n: number, one: string, many: string, zh: string) =>
  n === 1 ? t(`1 ${one}`, `1 ${zh}`) : t(`{n} ${many}`, `{n} ${zh}`).replace('{n}', String(n))

// Fills every `{name}`-style placeholder of a line.
const fill = (line: string, values: Record<string, string>) =>
  line.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match)

type Item = { key: string; text: string; action?: { label: string; section: Section } }

/** What still needs a hand, read live: a tracker connected meanwhile drops out of the list. */
function itemsOf(t: Translate, report: ImportResult, tasks: Record<string, Task>): Item[] {
  const waiting = new Map<string, { state: Task['state']; n: number }>()
  // The index holds a task under its full ref and its bare key alike.
  for (const task of new Set(Object.values(tasks))) {
    if (task.state !== 'not_connected' && task.state !== 'no_token') continue
    const key = `${task.state}:${task.source}`
    waiting.set(key, { state: task.state, n: (waiting.get(key)?.n ?? 0) + 1 })
  }
  const items: Item[] = []
  for (const [key, { state, n }] of waiting) {
    const source = key.slice(key.indexOf(':') + 1)
    const name = sourceName(source)
    const one = n === 1
    const words = { name, tasks: count(t)(n, 'task', 'tasks', '个任务') }
    items.push(
      state === 'not_connected'
        ? {
            key,
            text: fill(
              one
                ? t(
                    '{tasks} from {name} shows what it was at export. It goes live once this tiko is connected to {name}.',
                    '来自 {name} 的 {tasks} 显示的是导出时的内容。此 tiko 连接到 {name} 后，它将变为实时数据。',
                  )
                : t(
                    '{tasks} from {name} show what they were at export. They go live once this tiko is connected to {name}.',
                    '来自 {name} 的 {tasks} 显示的是导出时的内容。此 tiko 连接到 {name} 后，它们将变为实时数据。',
                  ),
              words,
            ),
            action: { label: t('Task source', '任务来源'), section: 'task-source' },
          }
        : {
            key,
            text: fill(
              one
                ? t(
                    '{tasks} from {name} waits for your {name} {credential}.',
                    '来自 {name} 的 {tasks} 正在等待你配置 {name} {credential}。',
                  )
                : t(
                    '{tasks} from {name} wait for your {name} {credential}.',
                    '来自 {name} 的 {tasks} 正在等待你配置 {name} {credential}。',
                  ),
              { ...words, credential: credentialName(source) },
            ),
            action: { label: t('My tracker', '我的跟踪器'), section: 'tracker' },
          },
    )
  }
  // Planning notes share one button, under the last of them.
  const lastPlanning = report.notes.findLastIndex((note) => note.kind !== 'picture')
  report.notes.forEach((note, i) => {
    items.push({
      key: `note-${i}`,
      text: note.text,
      action:
        i === lastPlanning
          ? { label: t('Stages and people', '阶段与成员'), section: 'planning' }
          : undefined,
    })
  })
  return items
}

export function ImportReport({
  report,
  tasks,
  onClose,
}: {
  report: ImportResult
  tasks: Record<string, Task>
  onClose: () => void
}) {
  const t = useT()
  const moved = KINDS.filter(([kind]) => report.moved[kind]).map(([kind, one, many, zh]) =>
    count(t)(report.moved[kind], one, many, zh),
  )
  const items = itemsOf(t, report, tasks)
  return (
    <div
      role="region"
      aria-label={t('Import report', '导入报告')}
      className="bg-card absolute top-20 right-4 z-20 flex max-h-[calc(100%-7rem)] w-80 max-w-[calc(100%-2rem)] flex-col gap-3 overflow-auto rounded-lg border p-3 shadow-md"
    >
      <div className="flex items-start gap-2">
        <CircleCheck className="text-primary mt-0.5 size-4 shrink-0" strokeWidth={2} />
        <div className="flex-1">
          <p className="text-sm font-medium">{t('Board imported', '画板已导入')}</p>
          {moved.length > 0 && (
            <p className="text-muted-foreground text-[13px]">{moved.join(' · ')}</p>
          )}
        </div>
        <Button size="icon-xs" variant="ghost" aria-label={t('Close', '关闭')} onClick={onClose}>
          <X />
        </Button>
      </div>
      {items.length > 0 && (
        <ul className="flex flex-col gap-2 border-t pt-3">
          {items.map((item) => (
            <li key={item.key} className="flex flex-col items-start gap-1 text-[13px]">
              <span>{item.text}</span>
              {item.action && (
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => openSettings(item.action!.section)}
                >
                  {item.action.label}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
