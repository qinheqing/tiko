import { Trash2 } from 'lucide-react'
import { useId, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import type { TaskLink } from '@/canvas/tasks-context'
import type { TimerData } from '@/canvas/types'
import { notifyPermission } from '@/focus/alerts'
import { useT } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { useNow } from './clock'
import {
  formatDue,
  formatLeftLong,
  parseWhen,
  presets,
  suggestionNote,
  suggestWhen,
  whenHint,
} from './time'
import {
  DEFAULT_MS,
  describeWatch,
  finish,
  goesOffAt,
  repeats,
  setDue,
  setRepeat,
  snooze,
  snoozes,
  timerState,
  watchStatus,
} from './timer'

type Props = {
  data: TimerData
  /** The element the timer is attached to, as the timer names it. */
  holder?: string
  /** The task card the timer is attached to and its current status, when it is loaded. */
  task?: TaskLink & { status: string }
  onChange: (data: TimerData) => void
  onDelete: () => void
}

type Choice<T> = { value: T; label: string }

function Segmented<T>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: Choice<T>[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div role="group" aria-label={label} className="bg-muted flex gap-0.5 rounded-md p-0.5">
      {options.map((option) => (
        <Button
          key={option.label}
          type="button"
          size="xs"
          variant={option.value === value ? 'outline' : 'ghost'}
          aria-pressed={option.value === value}
          className={cn('flex-1 font-normal', option.value === value && 'bg-card shadow-xs')}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </Button>
      ))}
    </div>
  )
}

const MODES: (t: T) => Choice<'time' | 'status'>[] = (t) => [
  { value: 'time', label: t('At a time', '到点响铃') },
  { value: 'status', label: t('When the status changes', '状态变更时') },
]
type T = ReturnType<typeof useT>

/** Popover content of a timer: what it waits for and when it goes off. */
export function TimerEditor({ data, holder, task, onChange, onDelete }: Props) {
  const t = useT()
  const REPEATS = repeats()
  const SNOOZES = snoozes()
  const now = useNow()
  const id = useId()
  const [input, setInput] = useState('')
  const state = timerState(data, now)
  const at = goesOffAt(data)
  const typed = parseWhen(input, now)
  const suggestions = suggestWhen(input, now)
  // Half-typed input that can still become a time is not an error yet.
  const unfinished = typed !== null && 'error' in typed && suggestions.length > 0
  const blocked = ['denied', 'unsupported'].includes(notifyPermission())

  const apply = (text: string) => {
    const when = parseWhen(text, now)
    if (!when || 'error' in when) return
    onChange(setDue(data, when.at))
    setInput('')
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    apply(input)
  }
  const complete = (event: KeyboardEvent) => {
    if (event.key !== 'Tab' || event.shiftKey || suggestions.length === 0) return
    event.preventDefault()
    setInput(suggestions[0].input)
  }

  const watch = data.watch
  const repeat = REPEATS.find((r) => r.value === data.repeat)!
  const series = data.repeat ? ` · ${repeat.label}` : ''
  const line = watch
    ? state === 'fired'
      ? `${describeWatch(watch)}${t('.', '。')}`
      : state === 'done'
        ? `${t('Done.', '已完成。')}${describeWatch(watch)}${t('.', '。')}`
        : t('Goes off {watch}.', '{watch}响铃。').replace('{watch}', describeWatch(watch))
    : typed
      ? 'error' in typed
        ? unfinished
          ? t(
              'Keep typing or pick a suggestion. Tab takes the first one.',
              '请继续输入或选择一个建议。按 Tab 采用第一个。',
            )
          : typed.error
        : `${t('Goes off {when}', '{when}响铃').replace('{when}', formatDue(typed.at, now))} · ${t('in {left}', '{left}后').replace('{left}', formatLeftLong(typed.at - now))}${t('. Press Enter to set.', '。按回车设置。')}`
      : at === null
        ? t('Waiting.', '等待中。')
        : state === 'fired'
          ? `${t('Went off {when}', '已于 {when} 响铃').replace('{when}', formatDue(at, now))}${series}${t('.', '。')}`
          : state === 'done'
            ? `${t('Done.', '已完成。')}${t('Was set for {when}.', '原定于 {when}。').replace('{when}', formatDue(at, now))}`
            : `${t('Goes off {when}', '{when}响铃').replace('{when}', formatDue(at, now))} · ${t('in {left}', '{left}后').replace('{left}', formatLeftLong(at - now))}${series}${t('.', '。')}`

  const setMode = (mode: 'time' | 'status') => {
    if (mode === 'status' && task) onChange(watchStatus(data, task, task.status))
    if (mode === 'time' && watch) onChange(setDue(data, now + DEFAULT_MS))
  }

  return (
    <div className="flex flex-col gap-2.5">
      {holder && (
        <p className="text-muted-foreground text-[12px]">
          {t('Attached to {holder}', '附着在 {holder} 上').replace('{holder}', holder)}
        </p>
      )}
      <Textarea
        value={data.note}
        onChange={(event) => onChange({ ...data, note: event.target.value })}
        placeholder={t('What are you waiting for?', '你在等待什么？')}
        aria-label={t('Note', '备注')}
        maxLength={500}
        rows={2}
        autoFocus
        className="min-h-0 resize-none text-[14px] md:text-[14px]"
      />
      {(task || watch) && (
        <Segmented
          label={t('Goes off', '响铃方式')}
          options={MODES(t)}
          value={watch ? 'status' : 'time'}
          onChange={setMode}
        />
      )}
      {!watch && (
        <form onSubmit={submit} className="flex flex-col gap-1.5">
          <label htmlFor={id} className="text-muted-foreground text-[13px]">
            {t('Goes off in or at', '多久后或何时响铃')}
          </label>
          <Input
            id={id}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={complete}
            placeholder={whenHint()}
            autoComplete="off"
            spellCheck={false}
          />
          {suggestions.length > 0 ? (
            <div
              role="group"
              aria-label={t('Suggestions', '建议')}
              className="flex flex-wrap gap-1"
            >
              {suggestions.map((suggestion) => (
                <Button
                  key={suggestion.input}
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => apply(suggestion.input)}
                >
                  {suggestion.input}
                  {suggestionNote(suggestion, now) && (
                    <span className="text-muted-foreground font-normal">
                      {suggestionNote(suggestion, now)}
                    </span>
                  )}
                </Button>
              ))}
            </div>
          ) : (
            <div className="flex flex-wrap gap-1">
              {presets().map((preset) => (
                <Button
                  key={preset.label}
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => apply(preset.input)}
                >
                  {preset.label}
                </Button>
              ))}
            </div>
          )}
          <Segmented
            label={t('Repeat', '重复')}
            options={REPEATS}
            value={data.repeat}
            onChange={(value) => onChange(setRepeat(data, value))}
          />
        </form>
      )}
      <p
        role="status"
        className={cn(
          'text-[13px]',
          typed && 'error' in typed && !unfinished ? 'text-destructive' : 'text-muted-foreground',
        )}
      >
        {line}
      </p>
      {blocked && (
        <p className="text-muted-foreground text-[12px]">
          {t(
            'Notifications are off for this site, so only the board shows a reminder that goes off.',
            '此站点的浏览器通知已关闭，提醒响铃时只在画板上显示。',
          )}
        </p>
      )}
      <div className="flex items-center gap-1 border-t pt-2">
        {state === 'fired' && (
          <>
            <Button size="sm" onClick={() => onChange(finish(data, now))}>
              {t('Done', '完成')}
            </Button>
            {SNOOZES.map(({ label, ms }) => (
              <Button
                key={label}
                size="sm"
                variant="ghost"
                onClick={() => onChange(snooze(data, ms, now))}
              >
                {label}
              </Button>
            ))}
          </>
        )}
        {(state === 'running' || state === 'soon' || state === 'watching') && (
          <Button size="sm" variant="ghost" onClick={() => onChange(finish(data, now))}>
            {data.repeat && !watch
              ? t('Skip to the next time', '跳到下一次')
              : t('Mark done', '标记为完成')}
          </Button>
        )}
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={t('Delete reminder', '删除提醒')}
          title={t('Delete reminder', '删除提醒')}
          className="text-muted-foreground ml-auto"
          onClick={onDelete}
        >
          <Trash2 strokeWidth={1.75} />
        </Button>
      </div>
    </div>
  )
}
