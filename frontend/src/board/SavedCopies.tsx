import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { copiesKey, restoreCopy, type BoardCopy, type BoardSummary } from '@/api/boards'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { relativeTime, shortDate } from '@/lib/time'
import { useT } from '@/lib/i18n'
import { toastError } from '@/lib/toast'

const clock = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})
// "Nov 30, 01:53", in words like every date in the app.
const savedAt = { format: (at: Date) => `${shortDate(at.getTime())}, ${clock.format(at)}` }

function what(t: (en: string, zh: string) => string, copy: BoardCopy) {
  const who = copy.by ?? t('Someone who left', '已离开的人')
  return copy.reason === 'key'
    ? t("Before {who}'s API key changed it", '{who} 的 API 密钥更改之前').replace('{who}', who)
    : t('Before {who} restored it', '{who} 恢复之前').replace('{who}', who)
}

type Props = {
  board: BoardSummary
  copies: BoardCopy[]
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** The board as it was before an agent changed people's work, to put back without the agent. */
export function SavedCopiesDialog({ board, copies, open, onOpenChange }: Props) {
  const t = useT()
  const queryClient = useQueryClient()
  const [picked, setPicked] = useState<BoardCopy | null>(null)
  const restore = useMutation({
    mutationFn: (copy: BoardCopy) => restoreCopy(board.id, copy.id),
    onSuccess: (_, copy) => {
      void queryClient.invalidateQueries({ queryKey: copiesKey(board.id) })
      setPicked(null)
      onOpenChange(false)
      toast.success(
        t('Board restored to {at}', '画板已恢复到 {at}').replace(
          '{at}',
          savedAt.format(new Date(copy.saved_at)),
        ),
      )
    },
    onError: toastError,
  })
  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('Saved copies', '已保存副本')}</DialogTitle>
            <DialogDescription>
              {t(
                "tiko saves the board before an API key changes or removes people's work, and before each restore. Copies are kept for 14 days.",
                'tiko 会在 API 密钥更改或删除他人工作成果之前，以及每次恢复之前保存画板。副本保留 14 天。',
              )}
            </DialogDescription>
          </DialogHeader>
          {copies.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t('No copies yet.', '暂无副本。')}</p>
          ) : (
            <ul className="-mx-2 max-h-80 overflow-y-auto">
              {copies.map((copy) => (
                <li
                  key={copy.id}
                  className="hover:bg-accent flex items-center gap-3 rounded-md px-2 py-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">{what(t, copy)}</p>
                    <p className="text-muted-foreground text-[12px]">
                      <time dateTime={copy.saved_at} title={relativeTime(copy.saved_at) ?? ''}>
                        {savedAt.format(new Date(copy.saved_at))}
                      </time>{' '}
                      ·{' '}
                      {copy.elements === 1
                        ? t('1 element', '1 个元素')
                        : t('{n} elements', '{n} 个元素').replace('{n}', String(copy.elements))}
                    </p>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => setPicked(copy)}>
                    {t('Restore', '恢复')}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={picked !== null} onOpenChange={(next) => !next && setPicked(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t('Restore this copy?', '恢复此副本？')}</DialogTitle>
            <DialogDescription>
              {t(
                '"{name}" goes back to how it was on {at}, for everyone who has it open{public}. The board as it is now is saved first, so you can undo this the same way.',
                '"{name}"将恢复到 {at} 时的状态，对所有打开此画板的人生效{public}。当前画板会先保存一份副本，因此你可以用同样的方式撤销此操作。',
              )
                .replace('{name}', board.name)
                .replace('{at}', picked ? savedAt.format(new Date(picked.saved_at)) : '')
                .replace(
                  '{public}',
                  board.public ? t(' and on its public link', '，公开链接的访问者亦然') : '',
                )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPicked(null)}>
              {t('Cancel', '取消')}
            </Button>
            <Button disabled={restore.isPending} onClick={() => picked && restore.mutate(picked)}>
              {t('Restore', '恢复')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
