import { Minus, Plus, RotateCcw, SkipForward, Volume1, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { askNotify, notifyPermission, type NotifyPermission } from './alerts'
import type * as library from './library'
import * as music from './music'
import { updateSettings, updateTimer, useFocus } from './store'
import { LIMITS, reset, skip, type TimerSettings } from './timer'
import { useT } from '@/lib/i18n'
import { Scroller } from '@/components/Scroller'

type Length = keyof typeof LIMITS

function Stepper({ field, label, unit }: { field: Length; label: string; unit?: string }) {
  const t = useT()
  const { settings } = useFocus()
  const value = settings[field]
  const [min, max] = LIMITS[field]
  const id = useId()
  return (
    <div className="flex min-h-7 items-center justify-between gap-2">
      <span id={id}>{label}</span>
      <div role="group" aria-labelledby={id} className="flex h-7 items-center rounded-md border">
        <button
          type="button"
          aria-label={`${t('Less', '减少')}${label}`}
          disabled={value <= min}
          onClick={() => updateSettings({ [field]: value - 1 })}
          className="text-muted-foreground hover:bg-muted hover:text-foreground grid h-full w-6 place-items-center rounded-l-md disabled:opacity-40"
        >
          <Minus className="size-3" strokeWidth={1.75} />
        </button>
        <span className="w-14 text-center font-mono text-[12px] tabular-nums" aria-live="polite">
          {value}
          {unit && ` ${unit}`}
        </span>
        <button
          type="button"
          aria-label={`${t('More', '增加')}${label}`}
          disabled={value >= max}
          onClick={() => updateSettings({ [field]: value + 1 })}
          className="text-muted-foreground hover:bg-muted hover:text-foreground grid h-full w-6 place-items-center rounded-r-md disabled:opacity-40"
        >
          <Plus className="size-3" strokeWidth={1.75} />
        </button>
      </div>
    </div>
  )
}

function Toggle({
  label,
  checked,
  onChange,
  hint,
}: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
  hint?: string
}) {
  const id = useId()
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex min-h-6 items-center justify-between gap-2">
        <label htmlFor={id}>{label}</label>
        <Switch id={id} checked={checked} onCheckedChange={onChange} />
      </div>
      {hint && <p className="text-muted-foreground text-[12px]">{hint}</p>}
    </div>
  )
}

function blocked(t: (en: string, zh: string) => string, permission: NotifyPermission) {
  if (permission === 'denied')
    return t(
      'Notifications are blocked for this site in the browser settings.',
      '此网站的通知已被浏览器设置拦截。',
    )
  if (permission === 'unsupported')
    return t('This browser does not show notifications.', '此浏览器不支持通知。')
  return undefined
}

function TimerTab() {
  const t = useT()
  const { settings } = useFocus()
  const [permission, setPermission] = useState(notifyPermission)
  const set = (patch: Partial<TimerSettings>) => updateSettings(patch)

  async function toggleNotify(on: boolean) {
    set({ notify: on })
    if (on) setPermission(await askNotify())
  }

  return (
    <div className="flex flex-col gap-2 text-[13px]">
      <div className="flex gap-1.5">
        <Button
          variant="outline"
          size="sm"
          className="flex-1"
          onClick={() => updateTimer((timer, s) => skip(timer, s))}
        >
          <SkipForward strokeWidth={1.75} />
          {t('Skip phase', '跳过本时段')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="flex-1"
          onClick={() => updateTimer((_, s) => reset(s))}
        >
          <RotateCcw strokeWidth={1.75} />
          {t('Reset cycle', '重置周期')}
        </Button>
      </div>
      <div className="bg-border h-px" />
      <Stepper field="focus" label={t('Focus', '专注')} unit={t('min', '分钟')} />
      <Stepper field="short" label={t('Short break', '短休息')} unit={t('min', '分钟')} />
      <Stepper field="long" label={t('Long break', '长休息')} unit={t('min', '分钟')} />
      <Stepper field="rounds" label={t('Rounds before long break', '长休息前的轮数')} />
      <div className="bg-border h-px" />
      <Toggle
        label={t('Sound at the end', '结束时播放提示音')}
        checked={settings.sound}
        onChange={(sound) => set({ sound })}
      />
      <Toggle
        label={t('Browser notification', '浏览器通知')}
        checked={settings.notify}
        onChange={toggleNotify}
        hint={settings.notify ? blocked(t, permission) : undefined}
      />
      <Toggle
        label={t('Start the next phase on its own', '自动开始下一时段')}
        checked={settings.autoStart}
        onChange={(autoStart) => set({ autoStart })}
      />
    </div>
  )
}

function protectionNote(t: (en: string, zh: string) => string, state: library.Protection) {
  if (state === 'protected')
    return t('Protected from automatic cleanup.', '已受保护，不会被自动清理。')
  if (state === 'unprotected')
    return t(
      'The browser may clear them when disk space runs low.',
      '磁盘空间不足时，浏览器可能会清除它们。',
    )
  return t(
    'Open tiko over HTTPS or on localhost to protect them from cleanup.',
    '请通过 HTTPS 或 localhost 访问 tiko，以免它们被清理。',
  )
}

function MusicTab() {
  const t = useT()
  const player = music.useMusic()
  const files = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLOListElement>(null)

  // A track added at the end of a long list is the current one, so keep it in view.
  useEffect(() => {
    list.current?.querySelector('[aria-current]')?.scrollIntoView?.({ block: 'nearest' })
  }, [player.index, player.tracks.length])
  return (
    <div className="flex flex-col gap-2 text-[13px]">
      <Scroller className="-mx-1" viewportClassName="max-h-[196px]">
        <ol ref={list} className="flex flex-col gap-px" aria-label={t('Tracks', '曲目')}>
          {player.tracks.map((track, i) => (
            <li key={music.trackKey(track)} className="group/track relative">
              <button
                type="button"
                aria-current={i === player.index || undefined}
                onClick={() => music.pick(i)}
                className="hover:bg-muted aria-current:bg-muted flex w-full items-center gap-2 rounded px-1.5 py-1 text-left text-[12px] aria-current:font-semibold"
              >
                <span className="text-muted-foreground w-4 font-mono tabular-nums">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate">
                  {t(track.title, track.zh ?? track.title)}{' '}
                  <span className="text-muted-foreground font-normal">
                    · {track.author}
                    {track.unsaved && t(', this tab only', '，仅限此标签页')}
                  </span>
                </span>
                {track.duration !== undefined && (
                  <span className="text-muted-foreground font-mono font-normal tabular-nums">
                    {music.formatDuration(track.duration)}
                  </span>
                )}
              </button>
              {track.id && (
                <button
                  type="button"
                  aria-label={`${t('Remove', '移除')}${t(track.title, track.zh ?? track.title)}`}
                  onClick={() => music.removeOwnTrack(track.id!)}
                  className="text-muted-foreground bg-muted hover:text-foreground absolute top-1/2 right-1 grid h-5 w-8 justify-items-end pr-0.5 -translate-y-1/2 place-items-center rounded opacity-0 group-hover/track:opacity-100 focus-visible:opacity-100"
                >
                  <X className="size-3" strokeWidth={1.75} />
                </button>
              )}
            </li>
          ))}
        </ol>
      </Scroller>
      <Button
        variant="ghost"
        size="sm"
        className="text-muted-foreground -mx-1 justify-start"
        onClick={() => files.current?.click()}
      >
        <Plus strokeWidth={1.75} />
        {t('Add your own tracks', '添加你自己的曲目')}
      </Button>
      {player.saveError && (
        <p role="alert" className="text-destructive text-[12px] leading-snug">
          {player.saveError}
        </p>
      )}
      {player.storage && (
        <p className="text-muted-foreground text-[12px] leading-snug">
          {t(
            'Your files: {size} in this browser. ',
            '你的文件：{size}，保存在此浏览器中。',
          ).replace('{size}', music.formatBytes(player.storage.bytes))}
          {protectionNote(t, player.storage.protection)}
        </p>
      )}
      <input
        ref={files}
        type="file"
        accept="audio/*"
        multiple
        hidden
        onChange={(event) => {
          if (event.target.files) void music.addFiles(event.target.files)
          event.target.value = ''
        }}
      />
      <div className="bg-border h-px" />
      <label className="text-muted-foreground flex items-center gap-2">
        <Volume1 className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
        <span className="sr-only">{t('Volume', '音量')}</span>
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(player.volume * 100)}
          onChange={(event) => music.setVolume(Number(event.target.value) / 100)}
          className="accent-muted-foreground h-4 flex-1"
        />
      </label>
      <Toggle
        label={t('Pause music on breaks', '休息时暂停音乐')}
        checked={player.pauseOnBreaks}
        onChange={music.setPauseOnBreaks}
      />
      <p className="text-muted-foreground text-[11px]">
        {t(
          'Tracks by HoliznaCC0 and omfgdude, CC0, via OpenGameArt. Your own files stay in this browser and are never uploaded.',
          '内置曲目来自 OpenGameArt，作者 HoliznaCC0 和 omfgdude，遵循 CC0 许可。你自己的文件只保存在此浏览器中，不会上传。',
        )}
      </p>
    </div>
  )
}

const TABS = [
  { id: 'timer', label: 'Timer', zh: '计时器', Panel: TimerTab },
  { id: 'music', label: 'Music', zh: '音乐', Panel: MusicTab },
] as const

export function FocusSettings() {
  const t = useT()
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('timer')
  const id = useId()
  const { Panel } = TABS.find((t) => t.id === tab)!
  return (
    <div className="flex flex-col gap-2.5">
      <div role="tablist" className="bg-muted flex gap-0.5 rounded-md p-0.5">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            id={`${id}-${item.id}`}
            aria-selected={tab === item.id}
            aria-controls={`${id}-panel`}
            onClick={() => setTab(item.id)}
            className="text-muted-foreground aria-selected:bg-card aria-selected:text-foreground flex-1 rounded px-2 py-0.5 text-[12px] aria-selected:shadow-xs"
          >
            {t(item.label, item.zh)}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${tab}`}>
        <Panel />
      </div>
    </div>
  )
}
