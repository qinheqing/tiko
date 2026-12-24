import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pause, Play, Plus, RotateCw, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import {
  changeWebhook,
  hookUrl,
  listDeliveries,
  listWebhooks,
  makeWebhook,
  removeWebhook,
  replaceSecret,
  type Delivery,
  type Webhook,
} from '@/api/webhooks'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useT } from '@/lib/i18n'
import { shortDate } from '@/lib/time'
import { toastError } from '@/lib/toast'
import { TokenBox } from '@/settings/sections/ApiKeys'
import { SectionHeader } from '@/settings/sections/Section'

const WEBHOOKS = ['webhooks']
const GUIDE = 'https://docs.tiko.run/webhooks/'

const SAID: Record<string, readonly [string, string]> = {
  added: ['added', '新增'],
  changed: ['changed', '变更'],
  archived: ['archived', '归档'],
  unarchived: ['unarchived', '取消归档'],
  owned_elsewhere: ['owned elsewhere', '由他处管理'],
}

function said(delivery: Delivery, t: (en: string, zh: string) => string) {
  const { summary } = delivery
  if (typeof summary.error === 'string') return summary.error
  const parts = Object.keys(SAID)
    .filter((name) => Number(summary[name]) > 0)
    .map((name) => `${summary[name]} ${t(...SAID[name])}`)
  return parts.join(', ') || t('Nothing changed', '无变更')
}

function Deliveries({ hook }: { hook: Webhook }) {
  const t = useT()
  const found = useQuery({
    queryKey: [...WEBHOOKS, hook.id, 'deliveries'],
    queryFn: () => listDeliveries(hook.id),
  })
  if (found.isPending) return null
  if (found.isError) {
    return (
      <div className="flex items-center gap-2">
        <p className="text-destructive text-[13px]">{found.error.message}</p>
        <Button size="sm" variant="outline" onClick={() => void found.refetch()}>
          {t('Try again', '重试')}
        </Button>
      </div>
    )
  }
  if (!found.data.length) {
    return (
      <p className="text-muted-foreground text-[13px]">
        {t('No deliveries yet.', '暂无投递记录。')}
      </p>
    )
  }
  return (
    <ul className="flex flex-col gap-1 text-[13px]">
      {found.data.map((d, i) => (
        <li key={`${d.at}-${i}`} className="flex gap-2">
          <span className="text-muted-foreground w-28 shrink-0 tabular-nums">
            {shortDate(new Date(d.at).getTime())}{' '}
            {new Date(d.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
          </span>
          <Badge variant={d.code === 200 ? 'secondary' : 'destructive'}>{d.code}</Badge>
          <span className="min-w-0 truncate">{said(d, t)}</span>
        </li>
      ))}
    </ul>
  )
}

function HookRow({
  hook,
  onSecret,
  held,
  hold,
}: {
  hook: Webhook
  onSecret: (secret: string) => void
  // One secret at a time, from its request until Done: no other one may replace it.
  held: boolean
  hold: (on: boolean) => void
}) {
  const t = useT()
  const queryClient = useQueryClient()
  const refresh = () => void queryClient.invalidateQueries({ queryKey: WEBHOOKS })
  const [open, setOpen] = useState(false)
  const pause = useMutation({
    mutationFn: () => changeWebhook(hook.id, { paused: !hook.paused }),
    onSuccess: refresh,
    onError: toastError,
  })
  const secret = useMutation({
    mutationFn: () => replaceSecret(hook.id),
    onMutate: () => hold(true),
    onSuccess: (made) => onSecret(made.secret),
    onError: (error) => {
      hold(false)
      toastError(error)
    },
  })
  const remove = useMutation({
    mutationFn: () => removeWebhook(hook.id),
    onSuccess: () => {
      refresh()
      void queryClient.invalidateQueries({ queryKey: ['planning'] })
    },
    onError: toastError,
  })
  const busy = pause.isPending || secret.isPending || remove.isPending
  return (
    <li className="flex flex-col gap-2 rounded-md border p-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="min-w-0 flex-1 truncate text-left font-medium"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {hook.name}
        </button>
        {hook.paused && <Badge variant="outline">{t('Paused', '已暂停')}</Badge>}
        <Button
          size="icon"
          variant="ghost"
          disabled={busy}
          aria-label={(hook.paused
            ? t('Resume {name}', '恢复 {name}')
            : t('Pause {name}', '暂停 {name}')
          ).replace('{name}', hook.name)}
          onClick={() => pause.mutate()}
        >
          {hook.paused ? <Play className="size-4" /> : <Pause className="size-4" />}
        </Button>
        <Button
          size="icon"
          variant="ghost"
          disabled={busy || held}
          aria-label={t('New secret for {name}', '为 {name} 生成新密钥').replace(
            '{name}',
            hook.name,
          )}
          title={t('A new secret; the old one stops working at once', '生成新密钥；旧密钥立即失效')}
          onClick={() => secret.mutate()}
        >
          <RotateCw className="size-4" />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          disabled={busy}
          aria-label={t('Remove {name}', '移除 {name}').replace('{name}', hook.name)}
          title={t('Its people stay, kept by hand from then on', '其成员会保留，此后由手动维护')}
          onClick={() => remove.mutate()}
        >
          <Trash2 className="size-4" />
        </Button>
      </div>
      <Input
        readOnly
        value={hookUrl(hook.id)}
        aria-label={t('Address of {name}', '{name} 的地址').replace('{name}', hook.name)}
        onFocus={(event) => event.target.select()}
        className="font-mono text-[12px]"
      />
      {open && <Deliveries hook={hook} />}
    </li>
  )
}

/** Webhooks of the workspace: People and teams come from a list the team keeps (spec 060). */
export function Webhooks() {
  const t = useT()
  const queryClient = useQueryClient()
  const hooks = useQuery({ queryKey: WEBHOOKS, queryFn: listWebhooks })
  const [name, setName] = useState('')
  const [secret, setSecret] = useState<string | null>(null)
  const [held, hold] = useState(false)
  const make = useMutation({
    mutationFn: () => makeWebhook(name.trim()),
    onMutate: () => hold(true),
    onSuccess: (made) => {
      setName('')
      setSecret(made.secret)
      void queryClient.invalidateQueries({ queryKey: WEBHOOKS })
    },
    onError: (error) => {
      hold(false)
      toastError(error)
    },
  })
  const done = () => {
    setSecret(null)
    hold(false)
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (name.trim()) make.mutate()
  }
  return (
    <div className="flex flex-col gap-5">
      <SectionHeader
        title={t('Webhooks', 'Webhook')}
        description={t(
          "A script or a spreadsheet sends the workspace's people and their teams here, and the list in Stages and people follows. Name and teams then change only where they are sent from.",
          '脚本或电子表格把工作区的成员及其团队发送到这里，“阶段与成员”中的列表随之更新。此后姓名和团队只能在发送方修改。',
        )}
      />
      <p className="text-muted-foreground text-[13px]">
        {t(
          'What to send and a ready script for a spreadsheet are in the ',
          '发送内容与现成的电子表格脚本见',
        )}
        <a className="underline" href={GUIDE} target="_blank" rel="noreferrer">
          {t('guide', '指南')}
        </a>
        {t('.', '。')}
      </p>
      {secret && <TokenBox token={secret} what="secret" onDone={done} />}
      {(hooks.data?.length ?? 0) > 0 && (
        <ul className="flex flex-col gap-2">
          {hooks.data!.map((hook) => (
            <HookRow key={hook.id} hook={hook} onSecret={setSecret} held={held} hold={hold} />
          ))}
        </ul>
      )}
      <form onSubmit={submit} className="flex items-center gap-2">
        <Input
          aria-label={t('Webhook name', 'Webhook 名称')}
          placeholder={t('Name, such as Unit people', '名称，例如 Unit people')}
          value={name}
          maxLength={60}
          onChange={(event) => setName(event.target.value)}
          className="flex-1"
        />
        <Button type="submit" disabled={!name.trim() || held}>
          <Plus className="size-4" />
          {t('Add webhook', '添加 Webhook')}
        </Button>
      </form>
    </div>
  )
}
