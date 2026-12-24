import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Upload } from 'lucide-react'
import { useState, type ChangeEvent } from 'react'
import { toast } from 'sonner'
import { importPeople, type Imported } from '@/api/planning'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { parsePeople, type TableRow } from '@/lib/peopleTable'
import { useT } from '@/lib/i18n'
import { toastError } from '@/lib/toast'

const SHOWN = 8

type Draft = { people: TableRow[]; archive_missing: boolean }

function Names({ title, names }: { title: string; names: string[] }) {
  const t = useT()
  if (!names.length) return null
  const more = names.length - SHOWN
  return (
    <p className="text-[13px]">
      <span className="font-medium">
        {title} {names.length}
        {t(':', '：')}
      </span>{' '}
      {names.slice(0, SHOWN).join(', ')}
      {more > 0 ? ` ${t('and {n} more', '以及另外 {n} 人').replace('{n}', String(more))}` : ''}
    </p>
  )
}

/** Import…: a CSV file or a pasted table, a preview, then the same change. Archiving people who
 * are not in the table is an admin's: the list is the whole workspace's. */
export function ImportPeople({ admin }: { admin: boolean }) {
  const t = useT()
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [archive, setArchive] = useState(false)
  // A preview stays bound to the table and the option it was checked with.
  const [checked, setChecked] = useState<{ sent: Draft; result: Imported } | null>(null)
  const table = text.trim() ? parsePeople(text) : null
  const draft: Draft = { people: table?.rows ?? [], archive_missing: archive }
  const preview =
    checked && JSON.stringify(checked.sent) === JSON.stringify(draft) ? checked.result : null
  const check = useMutation({
    mutationFn: (sent: Draft) => importPeople({ ...sent, dry_run: true }),
    onSuccess: (result, sent) => setChecked({ sent, result }),
  })
  const apply = useMutation({
    mutationFn: (sent: Draft) => importPeople({ ...sent, dry_run: false }),
    onSuccess: (done) => {
      void queryClient.invalidateQueries({ queryKey: ['planning'] })
      const { added, changed, archived } = done.counts
      toast(
        t('Imported: {a} added, {c} changed, {r} archived', '已导入：新增 {a}，变更 {c}，归档 {r}')
          .replace('{a}', String(added))
          .replace('{c}', String(changed))
          .replace('{r}', String(archived)),
      )
      setOpen(false)
      setText('')
      setChecked(null)
    },
    onError: toastError,
  })
  const edit = (next: string) => {
    setText(next)
    check.reset()
  }
  const file = async (event: ChangeEvent<HTMLInputElement>) => {
    const picked = event.target.files?.[0]
    if (picked) edit(await picked.text())
    event.target.value = ''
  }
  const nothing =
    preview && !preview.added.length && !preview.changed.length && !preview.archived.length
  return (
    <>
      <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
        <Upload className="size-4" />
        {t('Import…', '导入……')}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t('Import people', '导入成员')}</DialogTitle>
            <DialogDescription>
              {t(
                'One row per person: the name, then teams separated by ";". A first row with the headings name and teams is optional. People with the same name get the table\'s teams; new names are added.',
                '每人一行：先写姓名，再用“;”分隔团队。可在首行写上 name 和 teams 表头，也可省略。同名的人会更新为表中的团队，新的名字会被添加。',
              )}
            </DialogDescription>
          </DialogHeader>
          <Textarea
            aria-label={t('People table', '成员表格')}
            placeholder={t('Ann Lee,Payments\nBob Kim,Core;Web', '李明,支付\n王芳,核心;网站')}
            value={text}
            onChange={(event) => edit(event.target.value)}
            rows={7}
            className="max-h-48 font-mono text-[12px]"
          />
          <div className="flex items-center justify-between gap-2">
            <label className="text-[13px] underline-offset-2 hover:underline">
              <input
                type="file"
                accept=".csv,.tsv,.txt,text/csv"
                className="sr-only"
                aria-label={t('CSV file', 'CSV 文件')}
                onChange={(event) => void file(event)}
              />
              {t('Choose a CSV file', '选择 CSV 文件')}
            </label>
            <span className="text-muted-foreground text-[13px]">
              {table?.error ??
                (table ? t('{n} people', '{n} 人').replace('{n}', String(table.rows.length)) : '')}
            </span>
          </div>
          {admin && (
            <div className="flex items-center gap-2">
              <Checkbox
                id="import-archive"
                checked={archive}
                onCheckedChange={(on) => {
                  setArchive(on === true)
                  check.reset()
                }}
              />
              <Label htmlFor="import-archive" className="font-normal">
                {t(
                  'Archive people added by hand who are not in the table',
                  '归档手动添加且不在表中的成员',
                )}
              </Label>
            </div>
          )}
          {check.isError && <p className="text-destructive text-[13px]">{check.error.message}</p>}
          {preview && (
            <div className="bg-accent/60 flex flex-col gap-1 rounded-md border p-3">
              {nothing && (
                <p className="text-[13px]">{t('Nothing would change.', '没有任何变更。')}</p>
              )}
              <Names title={t('Added', '新增')} names={preview.added} />
              <Names title={t('Changed', '变更')} names={preview.changed} />
              <Names title={t('Archived', '归档')} names={preview.archived} />
              {preview.counts.owned_elsewhere > 0 && (
                <p className="text-muted-foreground text-[13px]">
                  {t(
                    '{n} come from a webhook and stay as they are.',
                    '其中 {n} 人来自 Webhook，保持不变。',
                  ).replace('{n}', String(preview.counts.owned_elsewhere))}
                </p>
              )}
            </div>
          )}
          <DialogFooter>
            {preview ? (
              <Button
                type="button"
                disabled={apply.isPending || Boolean(nothing)}
                onClick={() => apply.mutate(checked!.sent)}
              >
                {t('Import', '导入')}
              </Button>
            ) : (
              <Button
                type="button"
                disabled={!table?.rows.length || check.isPending}
                onClick={() => check.mutate(draft)}
              >
                {t('Check', '检查')}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
