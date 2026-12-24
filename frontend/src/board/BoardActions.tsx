import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { deleteBoard, renameBoard, type BoardList, type BoardSummary } from '@/api/boards'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useRestore } from '@/home/organize'
import { goTo } from '@/lib/navigation'
import { useT } from '@/lib/i18n'
import { ERROR_MS, toastError } from '@/lib/toast'

/** Inline name field in the top bar; Enter saves, Escape or leaving the field cancels. */
export function RenameBoardForm({ board, onDone }: { board: BoardSummary; onDone: () => void }) {
  const t = useT()
  const queryClient = useQueryClient()
  const [name, setName] = useState(board.name)
  const rename = useMutation({
    mutationFn: (value: string) => renameBoard(board.id, value),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['boards'] })
      onDone()
    },
    onError: toastError,
  })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const value = name.trim()
    if (!value || value === board.name) return onDone()
    rename.mutate(value)
  }
  return (
    <form onSubmit={submit} className="flex items-center gap-1">
      <label htmlFor="board-rename" className="sr-only">
        {t('Board name', '画板名称')}
      </label>
      <Input
        id="board-rename"
        value={name}
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') onDone()
        }}
        className="h-8 w-56"
        maxLength={100}
        autoFocus
        onFocus={(event) => event.target.select()}
        disabled={rename.isPending}
        aria-invalid={rename.isError}
      />
      <Button type="submit" size="icon" variant="ghost" aria-label={t('Save name', '保存名称')}>
        <Check strokeWidth={1.75} />
      </Button>
    </form>
  )
}

type TrashProps = {
  board: BoardSummary | null
  onOpenChange: (open: boolean) => void
}

/** Asks before a board moves to the trash, then offers to undo it. */
export function TrashBoardDialog({ board, onOpenChange }: TrashProps) {
  const t = useT()
  const queryClient = useQueryClient()
  const restore = useRestore()
  const trash = useMutation({
    mutationFn: (target: BoardSummary) => deleteBoard(target.id),
    onSuccess: (_, target) => {
      // Off the board first, so the app does not take it for one that was taken away.
      goTo(null, { replace: true })
      queryClient.setQueryData<BoardList>(['boards'], (list) =>
        list
          ? {
              boards: list.boards.filter((item) => item.id !== target.id),
              all: list.all.filter((item) => item.id !== target.id),
            }
          : list,
      )
      void queryClient.invalidateQueries({ queryKey: ['boards'] })
      void queryClient.invalidateQueries({ queryKey: ['trash'] })
      onOpenChange(false)
      toast.success(
        t('{name} moved to the trash', '{name} 已移入回收站').replace('{name}', target.name),
        {
          action: { label: t('Undo', '撤销'), onClick: () => restore.mutate(target.id) },
          // Long enough to reach Undo.
          duration: ERROR_MS,
        },
      )
    },
    onError: toastError,
  })
  return (
    <Dialog open={board !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{t('Move to trash?', '移入回收站？')}</DialogTitle>
          <DialogDescription>
            {t(
              '"{name}" waits in the trash for 30 days. Until you restore it, people it is shared with lose it and its public link stops working.',
              '“{name}”将在回收站中保留 30 天。在你恢复之前，与之共享的人将看不到它，它的公开链接也会失效。',
            ).replace('{name}', board?.name ?? '')}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('Cancel', '取消')}
          </Button>
          <Button
            variant="destructive"
            disabled={trash.isPending}
            onClick={() => board && trash.mutate(board)}
          >
            {t('Move to trash', '移入回收站')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
