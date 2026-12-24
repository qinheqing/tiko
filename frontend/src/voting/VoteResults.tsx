import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, Pencil, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import {
  deleteRound,
  getRound,
  renameRound,
  votesKey,
  type Round,
  type VotesOverview,
} from '@/api/votes'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useLang, useT } from '@/lib/i18n'
import { toastError } from '@/lib/toast'
import { cn } from '@/lib/utils'

const dateFormats = {
  en: new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }),
  zh: new Intl.DateTimeFormat('zh-CN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }),
}

/** A finished round's ranking, and the board's past rounds. */
export function VoteResults({
  boardId,
  overview,
  roundId,
  onPick,
  onClose,
  onFly,
  exists,
}: {
  boardId: string
  overview: VotesOverview | undefined
  /** The round shown; null lists the past rounds. */
  roundId: string | null
  onPick: (roundId: string | null) => void
  onClose: () => void
  onFly: (element: string) => void
  exists: (element: string) => boolean
}) {
  const t = useT()
  const client = useQueryClient()
  const lookup = useQuery({
    queryKey: [...votesKey(boardId), roundId],
    queryFn: () => getRound(boardId, roundId!),
    enabled: roundId !== null,
  })
  const round = lookup.data
  const [renaming, setRenaming] = useState(false)
  const reread = () => client.invalidateQueries({ queryKey: votesKey(boardId) })

  return (
    <div
      role="region"
      aria-label={t('Vote results', '投票结果')}
      className="bg-card absolute top-20 right-4 z-20 flex max-h-[calc(100%-7rem)] w-80 max-w-[calc(100%-2rem)] flex-col rounded-lg border shadow-md"
    >
      <div className="flex items-center gap-1 border-b p-2">
        {roundId !== null && (
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label={t('All votes', '全部投票')}
            onClick={() => onPick(null)}
          >
            <ChevronLeft />
          </Button>
        )}
        {roundId !== null && round && renaming ? (
          <form
            className="flex-1"
            onSubmit={(event) => {
              event.preventDefault()
              const name = new FormData(event.currentTarget).get('name')?.toString().trim()
              setRenaming(false)
              if (name && name !== round.name)
                renameRound(boardId, round.id, name).then(reread, toastError)
            }}
          >
            <Input
              name="name"
              defaultValue={round.name}
              maxLength={100}
              autoFocus
              className="h-7"
            />
          </form>
        ) : (
          <span className="flex-1 truncate px-1 text-sm font-semibold">
            {roundId === null ? t('Votes', '投票') : (round?.name ?? '…')}
          </span>
        )}
        {round?.can_manage && roundId !== null && !renaming && (
          <>
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={t('Rename vote', '重命名投票')}
              onClick={() => setRenaming(true)}
            >
              <Pencil />
            </Button>
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={t('Delete vote', '删除投票')}
              onClick={() =>
                deleteRound(boardId, round.id).then(() => {
                  onPick(null)
                  void reread()
                }, toastError)
              }
            >
              <Trash2 />
            </Button>
          </>
        )}
        <Button size="icon-xs" variant="ghost" aria-label={t('Close', '关闭')} onClick={onClose}>
          <X />
        </Button>
      </div>
      <div className="overflow-y-auto p-2">
        {roundId === null ? (
          <Past overview={overview} onPick={onPick} />
        ) : round ? (
          <Ranking round={round} onFly={onFly} exists={exists} />
        ) : lookup.isError ? (
          <div className="flex items-center gap-2 p-2 text-sm">
            <span className="text-muted-foreground flex-1">
              {t('The results did not load.', '结果加载失败。')}
            </span>
            <Button size="xs" variant="outline" onClick={() => void lookup.refetch()}>
              {t('Try again', '重试')}
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  )
}

function Past({
  overview,
  onPick,
}: {
  overview: VotesOverview | undefined
  onPick: (roundId: string) => void
}) {
  const t = useT()
  const lang = useLang()
  const past = overview?.past ?? []
  if (!past.length)
    return (
      <p className="text-muted-foreground p-2 text-sm">
        {t(
          'No votes yet. Select notes or cards and press Vote in the bar above them.',
          '还没有投票。选择便签或卡片，然后点击上方的投票按钮。',
        )}
      </p>
    )
  return (
    <ul className="flex flex-col">
      {past.map((round) => (
        <li key={round.id}>
          <button
            type="button"
            className="hover:bg-accent flex w-full items-baseline gap-2 rounded-md px-2 py-1.5 text-left text-sm"
            onClick={() => onPick(round.id)}
          >
            <span className="flex-1 truncate">{round.name}</span>
            <span className="text-muted-foreground shrink-0 text-xs">
              {dateFormats[lang].format(new Date(round.started_at))} ·{' '}
              {t('{n} voted', '{n} 人已投').replace('{n}', String(round.voted_count))}
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

function Ranking({
  round,
  onFly,
  exists,
}: {
  round: Round
  onFly: (element: string) => void
  exists: (element: string) => boolean
}) {
  const t = useT()
  const results = round.results ?? []
  const top = Math.max(1, ...results.map((r) => r.count))
  return (
    <>
      <p className="text-muted-foreground px-1 pb-2 text-xs">
        {t('{n} voted', '{n} 人已投').replace(
          '{n}',
          `${round.voted_count ?? 0} ${t(round.voted_count === 1 ? 'person' : 'people', '人')}`,
        )}{' '}
        · {round.anonymous ? t('anonymous', '匿名') : t('open', '公开')}
      </p>
      {!results.length && (
        <p className="text-muted-foreground px-1 text-sm">{t('Nobody voted.', '无人投票。')}</p>
      )}
      <ol className="flex flex-col gap-1">
        {results.map((row, index) => {
          const here = exists(row.element)
          return (
            <li key={row.element}>
              <button
                type="button"
                disabled={!here}
                className="hover:bg-accent flex w-full flex-col gap-1 rounded-md px-2 py-1.5 text-left disabled:hover:bg-transparent"
                onClick={() => onFly(row.element)}
              >
                <span className="flex items-baseline gap-2 text-sm">
                  <span className="text-muted-foreground w-4 shrink-0 text-xs tabular-nums">
                    {index + 1}
                  </span>
                  <span className={cn('line-clamp-2 flex-1', !here && 'text-muted-foreground')}>
                    {row.text || (here ? t('Untitled', '无标题') : '')}
                    {!here && (
                      <span className="block text-xs italic">
                        {t('No longer on the board', '已不在画板上')}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">{row.count}</span>
                </span>
                <span className="bg-muted ml-6 h-1.5 overflow-hidden rounded-full">
                  <span
                    className="bg-primary block h-full rounded-full"
                    style={{ width: `${(row.count / top) * 100}%` }}
                  />
                </span>
                {row.voters && (
                  <span className="text-muted-foreground ml-6 text-xs">
                    {row.voters
                      .map((v) => (v.count > 1 ? `${v.name} ×${v.count}` : v.name))
                      .join(', ')}
                  </span>
                )}
              </button>
            </li>
          )
        })}
      </ol>
    </>
  )
}
