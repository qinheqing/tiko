import { Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import type { Task } from '@/api/tasks'
import { keepOpenWhileSuggesting } from '@/canvas/JqlInput'
import { keepOpenWhileAsking } from '@/canvas/prefixQuestion'
import { CardSources } from '@/canvas/Toolbar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useT } from '@/lib/i18n'

type Props = {
  /** Called instead of opening when the plan has no room left. */
  onFull?: () => void
  onTasks: (tasks: Task[]) => void
  onPlain: (title: string) => void
}

/** One "Add" for the chart: a task from the tracker (keys, links or its query language) or a plain one. */
export function GanttAdd({ onFull, onTasks, onPlain }: Props) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [source, setSource] = useState<'tracker' | 'plain'>('tracker')

  return (
    <Popover open={open} onOpenChange={(next) => (next && onFull ? onFull() : setOpen(next))}>
      <PopoverTrigger asChild>
        <Button size="sm" variant={open ? 'secondary' : 'ghost'}>
          <Plus className="size-3.5" />
          {t('Add', '添加')}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="start"
        className="flex w-96 flex-col gap-2 p-2"
        onEscapeKeyDown={keepOpenWhileSuggesting}
        onInteractOutside={keepOpenWhileAsking}
      >
        <div role="tablist" className="bg-muted flex gap-0.5 rounded-md p-0.5">
          {(
            [
              ['tracker', t('From tracker', '来自跟踪器')],
              ['plain', t('Plain task', '普通任务')],
            ] as const
          ).map(([value, label]) => (
            <Button
              key={value}
              role="tab"
              size="sm"
              aria-selected={source === value}
              variant={source === value ? 'secondary' : 'ghost'}
              className="h-7 flex-1"
              onClick={() => setSource(value)}
            >
              {label}
            </Button>
          ))}
        </div>
        {source === 'tracker' ? (
          <CardSources onAdd={onTasks} onDone={() => setOpen(false)} listBelow />
        ) : (
          <PlainForm
            onAdd={(title) => {
              onPlain(title)
              setOpen(false)
            }}
          />
        )}
      </PopoverContent>
    </Popover>
  )
}

function PlainForm({ onAdd }: { onAdd: (title: string) => void }) {
  const t = useT()
  const [title, setTitle] = useState('')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (title.trim()) onAdd(title.trim())
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-1.5">
      <label htmlFor="plain-task" className="sr-only">
        {t('Title', '标题')}
      </label>
      <Input
        id="plain-task"
        value={title}
        maxLength={200}
        autoFocus
        autoComplete="off"
        placeholder={t('Design review', '设计评审')}
        onChange={(event) => setTitle(event.target.value)}
      />
      <p className="text-muted-foreground text-[13px]">
        {t(
          'Lives only on this board; dragged out, it becomes a sticky note.',
          '只存在于这个画板；拖出后会变成一条便签。',
        )}
      </p>
    </form>
  )
}
