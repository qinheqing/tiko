import { Vote } from 'lucide-react'
import { useState } from 'react'
import { endRound, extendRound, joinRound, type Round } from '@/api/votes'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { topOverlay } from '@/lib/overlays'
import { toastError } from '@/lib/toast'
import { useT } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { useNow } from '@/timers/clock'

// The countdown turns red for its last seconds.
const HURRY_MS = 10_000

function Countdown({ endsAt }: { endsAt: string | null }) {
  const t = useT()
  const now = useNow()
  if (!endsAt)
    return <span className="text-muted-foreground text-xs">{t('No time limit', '不限时')}</span>
  const left = Math.max(Date.parse(endsAt) - now, 0)
  const seconds = Math.ceil(left / 1000)
  const text = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
  return (
    <span
      aria-label={t('Time left', '剩余时间')}
      className={cn(
        'font-mono text-sm font-semibold tabular-nums',
        left <= HURRY_MS && 'text-destructive',
      )}
    >
      {text}
    </span>
  )
}

/** "7 of 10 done"; the starter and the owner open it to see who is still voting. */
function Progress({ round }: { round: Round }) {
  const t = useT()
  const text = t('{a} of {b} done', '{a}/{b} 已完成')
    .replace('{a}', String(round.done_count))
    .replace('{b}', String(round.joined_count))
  if (!round.still_voting) return <span className="text-muted-foreground text-xs">{text}</span>
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="text-muted-foreground hover:text-foreground text-xs underline decoration-dotted underline-offset-2"
        >
          {text}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto max-w-56 min-w-36 gap-0 p-1.5 text-xs">
        <p className="text-muted-foreground px-1.5 pb-1">
          {round.still_voting.length
            ? t('Still voting', '仍在投票')
            : t('Everyone is done', '所有人都已完成')}
        </p>
        <ul className="max-h-60 overflow-y-auto">
          {round.still_voting.map((name, index) => (
            <li key={index} className="truncate px-1.5 py-0.5">
              {name}
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  )
}

/** The running round at the top of the board, for everyone on it. */
export function VotePanel({
  boardId,
  round,
  folded,
  onFold,
  onRound,
}: {
  boardId: string
  round: Round
  folded: boolean
  onFold: (done: boolean) => void
  onRound: (round: Round) => void
}) {
  const t = useT()
  const [later, setLater] = useState<string | null>(null)
  const [ending, setEnding] = useState(false)
  const act = (call: Promise<Round>) => call.then(onRound, toastError)
  const join = () => act(joinRound(boardId, round.id))
  const manage = round.can_manage && (
    <>
      {round.ends_at && (
        <Button size="xs" variant="ghost" onClick={() => act(extendRound(boardId, round.id))}>
          {t('+1 min', '+1 分钟')}
        </Button>
      )}
      <Button size="xs" variant="ghost" onClick={() => setEnding(true)}>
        {t('End for everyone', '为所有人结束')}
      </Button>
    </>
  )

  let body
  if (!round.joined && later === round.id) {
    body = (
      <div className="flex items-center gap-2">
        <span className="truncate text-sm font-medium">{round.name}</span>
        <Countdown endsAt={round.ends_at} />
        <Button size="xs" onClick={join}>
          {t('Join', '加入')}
        </Button>
        {manage}
      </div>
    )
  } else if (!round.joined) {
    body = (
      <>
        <div className="flex items-center gap-2">
          <span className="truncate text-sm font-medium">{round.name}</span>
          <span className="ml-auto pl-3">
            <Countdown endsAt={round.ends_at} />
          </span>
        </div>
        <p className="text-muted-foreground text-xs">
          {t('{name} started a vote: {n} each{mode}.', '{name} 发起了一个投票：每人 {n}{mode}。')
            .replace('{name}', round.started_by.name)
            .replace(
              '{n}',
              `${round.votes} ${round.votes === 1 ? 'vote' : 'votes'}`.replace(/votes?/, (v) =>
                t(v, '票'),
              ),
            )
            .replace(
              '{mode}',
              round.anonymous ? t(', anonymous', '，匿名') : t(', open', '，公开'),
            )}
        </p>
        <div className="flex items-center gap-1.5">
          <Button size="sm" onClick={join}>
            {t('Join', '加入')}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setLater(round.id)}>
            {t('Not now', '暂不')}
          </Button>
          <span className="ml-auto flex">{manage}</span>
        </div>
      </>
    )
  } else if (folded) {
    body = (
      <div className="flex items-center gap-2">
        <span className="truncate text-sm font-medium">{round.name}</span>
        <Countdown endsAt={round.ends_at} />
        <Progress round={round} />
        <Button size="xs" variant="outline" onClick={() => onFold(false)}>
          {t('Change votes', '修改选票')}
        </Button>
        {manage}
      </div>
    )
  } else {
    body = (
      <>
        <div className="flex items-center gap-2">
          <span className="truncate text-sm font-medium">{round.name}</span>
          <span className="ml-auto pl-3">
            <Countdown endsAt={round.ends_at} />
          </span>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span aria-label={t('Votes left', '剩余选票')} className="font-medium">
            {t('{a} of {b} votes left', '剩余 {a} 票（共 {b}）')
              .replace('{a}', String(round.left))
              .replace('{b}', `${round.votes} ${round.votes === 1 ? 'vote' : 'votes'}`)
              .replace('votes', t('votes', '票'))}
          </span>
          <Progress round={round} />
        </div>
        <div className="flex items-center gap-1.5">
          <Button size="sm" onClick={() => onFold(true)}>
            {t('Done', '完成')}
          </Button>
          <span className="ml-auto flex">{manage}</span>
        </div>
      </>
    )
  }

  return (
    <>
      <div
        ref={topOverlay}
        role="region"
        aria-label={t('Vote', '投票')}
        className="bg-card absolute top-20 left-4 z-20 flex max-w-[calc(100%-2rem)] min-w-64 flex-col gap-2 rounded-lg border p-2.5 shadow-md"
      >
        <span className="text-muted-foreground flex items-center gap-1.5 text-[11px] font-medium tracking-wide uppercase">
          <Vote className="size-3.5" strokeWidth={2} />
          {t('Vote', '投票')}
        </span>
        {body}
      </div>
      <Dialog open={ending} onOpenChange={setEnding}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t('End the vote for everyone?', '为所有人结束投票？')}</DialogTitle>
            <DialogDescription>
              {t('{a} of {b} people are done.', '{b} 人中已有 {a} 人完成。')
                .replace('{a}', String(round.done_count))
                .replace('{b}', String(round.joined_count))}
              {t(
                ' Votes given so far count; nobody can vote after this.',
                '已投出的票有效；此后无人可以再投票。',
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEnding(false)}>
              {t('Cancel', '取消')}
            </Button>
            <Button
              onClick={() => {
                setEnding(false)
                void act(endRound(boardId, round.id))
              }}
            >
              {t('End vote', '结束投票')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
