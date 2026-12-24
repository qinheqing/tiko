import { RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { SyncSource } from '@/api/boards'
import { syncHealth, type SyncHealth } from '@/board/refresh-timing'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { SourceMark } from '@/sources/SourceMark'
import { useT } from '@/lib/i18n'
import { cn } from '@/lib/utils'

function ago(t: (en: string, zh: string) => string, timestamp: number, now: number) {
  const seconds = Math.max(0, Math.round((now - timestamp) / 1000))
  if (seconds < 60) return t('{n}s ago', '{n} 秒前').replace('{n}', String(seconds))
  const minutes = Math.round(seconds / 60)
  return minutes < 60
    ? t('{n}m ago', '{n} 分钟前').replace('{n}', String(minutes))
    : t('{n}h ago', '{n} 小时前').replace('{n}', String(Math.round(minutes / 60)))
}

const DOT: Record<SyncHealth, string> = {
  ok: 'bg-sync-ok',
  partial: 'bg-sync-partial',
  down: 'bg-destructive',
}

const healthLabel = (t: (en: string, zh: string) => string, health: SyncHealth) =>
  health === 'ok'
    ? t('All trackers in sync', '所有跟踪器均已同步')
    : health === 'partial'
      ? t('Some trackers are not syncing', '部分跟踪器未同步')
      : t('Not syncing', '未同步')

function describe(t: (en: string, zh: string) => string, error: NonNullable<SyncSource['error']>) {
  const message = `${error.message.replace(/\.$/, '')}.`
  return error.retry_after
    ? `${message} ${t('Next try in {n}s.', '{n} 秒后重试。').replace('{n}', String(error.retry_after))}`
    : message
}

function Dot({ health }: { health: SyncHealth }) {
  return <span aria-hidden className={cn('size-2.5 shrink-0 rounded-full', DOT[health])} />
}

function SourceRow({
  name,
  health,
  syncedAt,
  detail,
  now,
  source,
  t,
}: {
  name: string
  /** The tracker's id, for its mark; the tiko server's own row has none. */
  source?: string
  health: SyncHealth
  syncedAt: number
  detail?: string
  now: number
  t: (en: string, zh: string) => string
}) {
  const synced = syncedAt
    ? t('Synced {ago}', '{ago}同步').replace('{ago}', ago(t, syncedAt, now))
    : t('Not synced yet', '尚未同步')
  return (
    <li className="flex flex-col gap-0.5 px-1 py-1.5">
      <div className="flex items-center gap-2">
        <Dot health={health} />
        {source && <SourceMark source={source} />}
        <span className="text-[13px] font-medium">{name}</span>
        <span className="text-muted-foreground ml-auto text-[12px]">{synced}</span>
      </div>
      {detail && <p className="text-muted-foreground pl-[18px] text-[12px]">{detail}</p>}
    </li>
  )
}

type Props = {
  sources: SyncSource[]
  /** The tiko server itself did not answer. */
  serverError: Error | null
  syncedAt: number
  refreshing: boolean
  onRefresh: () => void
}

export function RefreshIndicator({ sources, serverError, syncedAt, refreshing, onRefresh }: Props) {
  const t = useT()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const health = syncHealth(sources, serverError)

  return (
    <div className="bg-card flex items-center gap-1 rounded-lg border p-1 text-[13px] shadow-md">
      <Popover>
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="font-normal"
            aria-label={t('Sync status', '同步状态')}
          >
            <Dot health={health} />
            <span className="text-muted-foreground" role="status">
              <span className="sr-only">{healthLabel(t, health)}. </span>
              {syncedAt
                ? t('Synced {ago}', '{ago}同步').replace('{ago}', ago(t, syncedAt, now))
                : t('Not synced yet', '尚未同步')}
            </span>
          </Button>
        </PopoverTrigger>
        <PopoverContent side="bottom" align="end" className="w-80 gap-1 p-2">
          <h2 className="text-muted-foreground px-1 text-[12px] font-medium">
            {t('Trackers', '跟踪器')}
          </h2>
          <ul className="flex flex-col">
            {serverError && (
              <SourceRow
                name={t('tiko server', 'tiko 服务器')}
                health="down"
                syncedAt={0}
                detail={serverError.message}
                now={now}
                t={t}
              />
            )}
            {sources.map((source) => (
              <SourceRow
                key={source.id}
                source={source.id}
                name={source.name}
                health={source.state === 'ok' ? 'ok' : 'down'}
                syncedAt={Date.parse(source.synced_at ?? '') || 0}
                detail={source.error ? describe(t, source.error) : (source.note ?? undefined)}
                now={now}
                t={t}
              />
            ))}
            {!serverError && sources.length === 0 && (
              <li className="text-muted-foreground px-1 py-1.5 text-[12px]">
                {t('Checking trackers…', '正在检查跟踪器……')}
              </li>
            )}
          </ul>
        </PopoverContent>
      </Popover>
      <Button variant="ghost" size="sm" onClick={onRefresh} disabled={refreshing}>
        <RefreshCw
          strokeWidth={1.75}
          className={cn(refreshing && 'animate-spin motion-reduce:animate-none')}
        />
        {t('Refresh all', '全部刷新')}
      </Button>
    </div>
  )
}
