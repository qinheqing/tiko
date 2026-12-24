import { LayoutDashboard, RotateCcw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type { TrashedBoard } from '@/api/trash'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { getLang, useT } from '@/lib/i18n'
import { goTo } from '@/lib/navigation'
import { relativeTime, timeLeft } from '@/lib/time'
import { useDeleteForever, useRestore, useTrash } from './organize'

// The language of the moment; kept in sync with src/lib/i18n.tsx.
const goneOn = {
  en: new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }),
  zh: new Intl.DateTimeFormat('zh-CN', { month: 'short', day: 'numeric' }),
}

type Props = { me?: string; admin: boolean }

/** Home's trash: deleted boards wait here 30 days; restore any, delete your own for good. */
export function Trash({ me, admin }: Props) {
  const t = useT()
  const trash = useTrash()
  const [purging, setPurging] = useState<TrashedBoard | null>(null)
  const boards = trash.data?.boards ?? []
  const restore = useRestore()
  const bringBack = (board: TrashedBoard) =>
    restore.mutate(board.id, {
      onSuccess: () =>
        toast.success(t('{n} restored', '已恢复“{n}”').replace('{n}', board.name), {
          action: { label: t('Open', '打开'), onClick: () => goTo(board.id) },
        }),
    })

  return (
    <div className="flex flex-col gap-4">
      <p className="text-muted-foreground text-[13px]">
        {t(
          'Boards wait here 30 days, then they are deleted for good.',
          '画板会在这里保留 30 天，之后被彻底删除。',
        )}
        {admin &&
          t(
            ' As an admin you see the trash of everyone in this workspace.',
            ' 管理员可以看到本工作区所有成员的回收站。',
          )}
      </p>
      {trash.isError && !trash.data && (
        <Alert variant="destructive">
          <AlertDescription className="flex items-center justify-between gap-3">
            {t('The trash did not load.', '回收站加载失败。')}
            <Button
              variant="outline"
              size="sm"
              disabled={trash.isFetching}
              onClick={() => void trash.refetch()}
            >
              {t('Try again', '重试')}
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {trash.isSuccess && boards.length === 0 && (
        <div className="rounded-lg border border-dashed p-8 text-[14px]">
          {t('The trash is empty.', '回收站是空的。')}
        </div>
      )}
      {boards.length > 0 && (
        <ul
          className="divide-y rounded-lg border"
          aria-label={t('Boards in the trash', '回收站中的画板')}
        >
          {boards.map((board) => {
            const own = board.owner?.id === me
            const by = board.deleted_by && board.deleted_by.id !== me ? board.deleted_by.name : ''
            const left = timeLeft(board.purge_at)
            return (
              <li
                key={board.id}
                className="grid min-h-11 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-1.5 sm:grid-cols-[minmax(0,1fr)_160px_120px_auto]"
              >
                <div className="flex min-w-0 flex-col">
                  <span className="flex min-w-0 items-center gap-2 text-[14px]">
                    <LayoutDashboard
                      className="text-muted-foreground size-4 shrink-0"
                      strokeWidth={1.75}
                    />
                    <span className="truncate font-medium">{board.name}</span>
                  </span>
                  <span className="text-muted-foreground flex min-w-0 pl-6 text-[12px] tabular-nums">
                    <span className="truncate">
                      {t('Deleted {when}', '{when}删除').replace(
                        '{when}',
                        relativeTime(board.deleted_at) ?? '',
                      )}
                      {by && t(' by {n}', ' 由 {n} 删除').replace('{n}', by ?? '')}
                    </span>
                    {/* On a phone the time left is the row's point: who and when give way first. */}
                    <span className="shrink-0 whitespace-pre sm:hidden"> · {left}</span>
                  </span>
                </div>
                <span className="text-muted-foreground hidden truncate text-[13px] sm:block">
                  {own ? t('You', '你') : board.owner?.name}
                </span>
                <span
                  className="text-muted-foreground hidden text-[12px] whitespace-nowrap tabular-nums sm:block"
                  title={t('Deleted for good on {d}', '将于 {d} 彻底删除').replace(
                    '{d}',
                    goneOn[getLang()].format(Date.parse(board.purge_at)),
                  )}
                >
                  {left}
                </span>
                <div className="flex items-center justify-end gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="size-8 text-[13px] sm:w-auto"
                    disabled={restore.isPending}
                    onClick={() => bringBack(board)}
                    aria-label={t('Restore {n}', '恢复 {n}').replace('{n}', board.name)}
                  >
                    <RotateCcw strokeWidth={1.75} />
                    <span className="hidden sm:inline">{t('Restore', '恢复')}</span>
                  </Button>
                  {own && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="hover:text-destructive size-8"
                      onClick={() => setPurging(board)}
                      aria-label={t('Delete {n} for good', '彻底删除 {n}').replace(
                        '{n}',
                        board.name,
                      )}
                    >
                      <Trash2 strokeWidth={1.75} />
                    </Button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
      <PurgeDialog board={purging} onClose={() => setPurging(null)} />
    </div>
  )
}

function PurgeDialog({ board, onClose }: { board: TrashedBoard | null; onClose: () => void }) {
  const t = useT()
  const purge = useDeleteForever(onClose)
  return (
    <Dialog open={board !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{t('Delete for good?', '彻底删除？')}</DialogTitle>
          <DialogDescription>
            {t(
              '"{n}" and everything on it will be deleted. This cannot be undone. Tasks stay in their tracker.',
              '“{n}”及其上的所有内容将被删除，且无法撤销。任务仍保留在各自的跟踪器中。',
            ).replace('{n}', board?.name ?? '')}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('Cancel', '取消')}
          </Button>
          <Button
            variant="destructive"
            disabled={purge.isPending}
            onClick={() => board && purge.mutate(board.id)}
          >
            {t('Delete for good', '彻底删除')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
