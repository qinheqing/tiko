import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Copy, Plus } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import {
  createApiKey,
  daysLeft,
  listApiKeys,
  revokeApiKey,
  type ApiKey,
  type ApiKeyScope,
} from '@/api/apiKeys'
import { listBoards } from '@/api/boards'
import { ApiError } from '@/api/client'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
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
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { copyLink } from '@/lib/copy'
import { useT } from '@/lib/i18n'
import { shortDate } from '@/lib/time'
import { toastError } from '@/lib/toast'
import { SectionHeader } from '@/settings/sections/Section'

const API_KEYS = ['api-keys']

function scopeNames(t: (en: string, zh: string) => string) {
  return {
    read: t('Read', '只读'),
    write: t('Read and write', '读写'),
    full: t('Full access', '完全访问'),
  } satisfies Record<ApiKeyScope, string>
}
const EXPIRY_DAYS = [7, 30, 90, 365]

function expiry(key: ApiKey, t: (en: string, zh: string) => string) {
  const days = daysLeft(key)
  if (days <= 0) return t('Expired', '已过期')
  return days === 1
    ? t('Expires in 1 day', '1 天后过期')
    : t('Expires in {n} days', '{n} 天后过期').replace('{n}', String(days))
}

function lastUsed(key: ApiKey, t: (en: string, zh: string) => string) {
  if (!key.last_used_on) return t('Never used', '从未使用')
  // A plain day from the server, so it is not shifted by the time zone.
  const [year, month, date] = key.last_used_on.split('-').map(Number)
  return t('Last used {date}', '上次使用：{date}').replace(
    '{date}',
    shortDate(new Date(year, month - 1, date).getTime()),
  )
}

/** A secret shown once, with a copy button. */
export function TokenBox({
  token,
  onDone,
  what = 'key',
}: {
  token: string
  onDone: () => void
  what?: 'key' | 'secret'
}) {
  const t = useT()
  const [copied, setCopied] = useState(false)
  const field = useRef<HTMLInputElement>(null)
  const copy = async () => {
    if (await copyLink(token, field.current, what)) setCopied(true)
  }
  return (
    <div className="bg-accent/60 flex flex-col gap-2 rounded-md border p-3">
      <p className="text-[13px]">
        {what === 'key'
          ? t('Copy this key now. It is not shown again.', '请立即复制此密钥，之后不会再次显示。')
          : t(
              'Copy this secret now. It is not shown again.',
              '请立即复制此密钥，之后不会再次显示。',
            )}
      </p>
      <div className="flex gap-2">
        <Input
          ref={field}
          readOnly
          value={token}
          aria-label={what === 'key' ? t('Key', '密钥') : t('Secret', '密钥')}
          onFocus={(event) => event.target.select()}
          className="font-mono text-[12px]"
        />
        <Button type="button" size="sm" variant="outline" onClick={() => void copy()}>
          {copied ? <Check strokeWidth={1.75} /> : <Copy strokeWidth={1.75} />}
          {copied ? t('Copied', '已复制') : t('Copy', '复制')}
        </Button>
      </div>
      <div>
        <Button type="button" size="sm" variant="ghost" onClick={onDone}>
          {t('Done', '完成')}
        </Button>
      </div>
    </div>
  )
}

function Choice({ value, id, label }: { value: string; id: string; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <RadioGroupItem value={value} id={id} />
      <Label htmlFor={id} className="font-normal">
        {label}
      </Label>
    </div>
  )
}

function CreateDialog({
  open,
  onOpenChange,
  onCreated,
  full,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated: (token: string) => void
  full: boolean
}) {
  const t = useT()
  const scopes: ApiKeyScope[] = full ? ['read', 'write', 'full'] : ['read', 'write']
  const queryClient = useQueryClient()
  const boards = useQuery({ queryKey: ['boards'], queryFn: listBoards, enabled: open })
  const [name, setName] = useState('')
  const [scope, setScope] = useState<ApiKeyScope>('read')
  const [reach, setReach] = useState<'all' | 'chosen'>('all')
  const [chosen, setChosen] = useState<Set<string>>(new Set())
  const [days, setDays] = useState('90')
  const [password, setPassword] = useState('')
  const [wrongPassword, setWrongPassword] = useState<string | null>(null)
  const create = useMutation({
    mutationFn: () =>
      createApiKey({
        name: name.trim(),
        scope,
        boards: reach === 'all' ? null : [...chosen],
        days: Number(days),
        password,
      }),
    onSuccess: (created) => {
      onCreated(created.token)
      onOpenChange(false)
      void queryClient.invalidateQueries({ queryKey: API_KEYS })
    },
    onError: (error) => {
      if (error instanceof ApiError && error.code === 'invalid_credentials') {
        setWrongPassword(error.message)
      } else toastError(error)
    },
  })
  const toggle = (id: string) =>
    setChosen((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const ready = name.trim() !== '' && password !== '' && (reach === 'all' || chosen.size > 0)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (ready) create.mutate()
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{t('New API key', '新建 API 密钥')}</DialogTitle>
            <DialogDescription>
              {t(
                'The key reaches what you can see on its boards, and the Planning they use: people, teams and days away. What it reads leaves tiko through whatever uses it.',
                '密钥可访问你在相应画板上能看到的内容，以及这些画板用到的排期数据：成员、团队和请假。它读到的内容会经由使用它的程序离开 tiko。',
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="api-key-name">{t('Name', '名称')}</Label>
            <Input
              id="api-key-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t('My agent', '我的智能体')}
              maxLength={60}
              required
            />
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">{t('Access', '权限')}</span>
            <RadioGroup
              aria-label={t('Access', '权限')}
              value={scope}
              onValueChange={(value) => setScope(value as ApiKeyScope)}
            >
              {scopes.map((item) => (
                <Choice
                  key={item}
                  value={item}
                  id={`api-key-scope-${item}`}
                  label={scopeNames(t)[item]}
                />
              ))}
            </RadioGroup>
            {scope === 'full' && (
              <p className="text-muted-foreground text-[13px]">
                {t(
                  "Rewrites and removes anything on boards you can edit, as you could. tiko saves a copy of a board before the key changes people's work.",
                  '可改写和删除你可编辑的画板上的任何内容，与你本人操作相同。在密钥改动他人的内容前，tiko 会先保存画板副本。',
                )}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">{t('Boards', '画板')}</span>
            <RadioGroup
              aria-label={t('Boards', '画板')}
              value={reach}
              onValueChange={(value) => setReach(value as 'all' | 'chosen')}
            >
              <Choice
                value="all"
                id="api-key-boards-all"
                label={t('All my boards', '我的所有画板')}
              />
              <Choice
                value="chosen"
                id="api-key-boards-chosen"
                label={t('Chosen boards', '选定的画板')}
              />
            </RadioGroup>
            {reach === 'chosen' && (
              <div className="max-h-48 overflow-y-auto rounded-md border p-1">
                {boards.isPending && (
                  <p className="text-muted-foreground p-1 text-[13px]">
                    {t('Loading boards…', '正在加载画板……')}
                  </p>
                )}
                {boards.isError && (
                  <p className="text-destructive p-1 text-[13px]">{boards.error.message}</p>
                )}
                {boards.isSuccess && boards.data.boards.length === 0 && (
                  <p className="text-muted-foreground p-1 text-[13px]">
                    {t('You have no boards yet.', '你还没有画板。')}
                  </p>
                )}
                <ul className="flex flex-col">
                  {boards.data?.boards.map((board) => (
                    <li key={board.id}>
                      <label className="hover:bg-accent flex w-full cursor-pointer items-center gap-2 rounded-sm px-1.5 py-1 text-[13px]">
                        <Checkbox
                          checked={chosen.has(board.id)}
                          onCheckedChange={() => toggle(board.id)}
                        />
                        <span className="min-w-0 flex-1 truncate">{board.name}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">{t('Expires in', '有效期')}</span>
            <RadioGroup aria-label={t('Expires in', '有效期')} value={days} onValueChange={setDays}>
              {EXPIRY_DAYS.map((count) => (
                <Choice
                  key={count}
                  value={String(count)}
                  id={`api-key-days-${count}`}
                  label={t('{n} days', '{n} 天').replace('{n}', String(count))}
                />
              ))}
            </RadioGroup>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="api-key-password">{t('Current password', '当前密码')}</Label>
            <Input
              id="api-key-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value)
                setWrongPassword(null)
              }}
              maxLength={1024}
              aria-invalid={wrongPassword !== null}
              required
            />
            {wrongPassword && <p className="text-destructive text-[13px]">{wrongPassword}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t('Cancel', '取消')}
            </Button>
            <Button type="submit" disabled={!ready || create.isPending}>
              {t('Create key', '创建密钥')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function RevokeDialog({
  apiKey,
  onOpenChange,
}: {
  apiKey: ApiKey | null
  onOpenChange: (open: boolean) => void
}) {
  const t = useT()
  const queryClient = useQueryClient()
  const revoke = useMutation({
    mutationFn: (id: string) => revokeApiKey(id),
    onSuccess: () => {
      toast.success(t('{name} revoked', '已撤销 {name}').replace('{name}', apiKey?.name ?? ''))
      onOpenChange(false)
    },
    onError: toastError,
    onSettled: () => queryClient.invalidateQueries({ queryKey: API_KEYS }),
  })
  return (
    <Dialog open={apiKey !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>
            {t('Revoke {name}?', '撤销 {name}？').replace('{name}', apiKey?.name ?? '')}
          </DialogTitle>
          <DialogDescription>
            {t(
              'Scripts and agents that use this key stop working. This cannot be undone.',
              '使用此密钥的脚本和智能体将停止工作。此操作无法撤销。',
            )}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('Cancel', '取消')}
          </Button>
          <Button
            variant="destructive"
            disabled={revoke.isPending}
            onClick={() => apiKey && revoke.mutate(apiKey.id)}
          >
            {t('Revoke', '撤销')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function KeyRow({ apiKey, onRevoke }: { apiKey: ApiKey; onRevoke: (key: ApiKey) => void }) {
  const t = useT()
  const boards =
    apiKey.boards === null
      ? t('All boards', '所有画板')
      : apiKey.boards.length === 1
        ? t('1 board', '1 个画板')
        : t('{n} boards', '{n} 个画板').replace('{n}', String(apiKey.boards.length))
  return (
    <li className="flex items-center gap-3 py-2.5">
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium">{apiKey.name}</span>
        <span className="text-muted-foreground truncate text-[12px]">
          <span className="font-mono">tiko_{apiKey.prefix}…</span> · {boards} ·{' '}
          {t('Created', '创建于')} {shortDate(Date.parse(apiKey.created_at))} · {expiry(apiKey, t)}{' '}
          · {lastUsed(apiKey, t)}
        </span>
      </div>
      <Badge variant="secondary">{scopeNames(t)[apiKey.scope]}</Badge>
      <Button variant="ghost" size="sm" className="-mr-2.5" onClick={() => onRevoke(apiKey)}>
        {t('Revoke', '撤销')}
      </Button>
    </li>
  )
}

export function ApiKeys() {
  const t = useT()
  const keys = useQuery({ queryKey: API_KEYS, queryFn: listApiKeys })
  const [creating, setCreating] = useState(false)
  const [token, setToken] = useState<string | null>(null)
  const [revoking, setRevoking] = useState<ApiKey | null>(null)
  return (
    <div className="flex flex-col gap-5">
      <SectionHeader
        title={t('API keys', 'API 密钥')}
        description={t(
          'A key lets your scripts and your own AI agent read your boards, and with write access add to them, rename them and restyle what is on them. What the agent reads leaves tiko through that agent.',
          '密钥可让你的脚本和你自己的 AI 智能体读取你的画板；拥有写权限时还能在其中添加内容、重命名以及调整样式。智能体读到的内容会经由该智能体离开 tiko。',
        )}
        action={
          keys.data?.enabled && (
            <Button size="sm" onClick={() => setCreating(true)}>
              <Plus strokeWidth={1.75} />
              {t('New key', '新建密钥')}
            </Button>
          )
        }
      />
      {token && <TokenBox token={token} onDone={() => setToken(null)} />}
      {keys.isPending && <p className="text-muted-foreground">{t('Loading…', '加载中……')}</p>}
      {keys.isError && (
        <Alert variant="destructive">
          <AlertDescription>{keys.error.message}</AlertDescription>
        </Alert>
      )}
      {keys.isSuccess && (
        <>
          {!keys.data.enabled && (
            <p className="text-muted-foreground text-[13px]">
              {t('Your admin has switched API keys off.', '管理员已关闭 API 密钥功能。')}
            </p>
          )}
          {keys.data.keys.length === 0 && keys.data.enabled && (
            <p className="text-muted-foreground text-[13px]">{t('No keys yet.', '还没有密钥。')}</p>
          )}
          {keys.data.keys.length > 0 && (
            <ul className="divide-y">
              {keys.data.keys.map((item) => (
                <KeyRow key={item.id} apiKey={item} onRevoke={setRevoking} />
              ))}
            </ul>
          )}
        </>
      )}
      {creating && (
        <CreateDialog
          open
          onOpenChange={setCreating}
          onCreated={setToken}
          full={keys.data?.full ?? false}
        />
      )}
      <RevokeDialog apiKey={revoking} onOpenChange={(open) => !open && setRevoking(null)} />
    </div>
  )
}
