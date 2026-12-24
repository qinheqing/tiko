import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import {
  getTracker,
  removeTrackerToken,
  saveTrackerToken,
  testJira,
  type Tracker,
} from '@/api/settings'
import { choosePrefix, forgetPrefix, getPrefixChoices } from '@/api/tasks'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { useT } from '@/lib/i18n'
import { toastError } from '@/lib/toast'
import { CalDavForm } from '@/settings/sections/CalDavForm'
import { SectionHeader } from '@/settings/sections/Section'
import { didOnboarding } from '@/onboarding/done'
import { SourceMark } from '@/sources/SourceMark'
import { TOKEN_SOURCES, sourceLabel } from '@/sources/registry'

const ATLASSIAN_TOKENS = 'https://id.atlassian.com/manage-profile/security/api-tokens'

type TokenSourceForm = (typeof TOKEN_SOURCES)[number]

const SOURCE_HINT = (t: (en: string, zh: string) => string) => ({
  set: t(
    'Your token is stored. Enter a new one to replace it.',
    '令牌已保存。输入新令牌即可替换。',
  ),
  unreadable: t(
    'Your stored token no longer works here: the secret key changed. Enter it again.',
    '已保存的令牌在此已失效：密钥已更改。请重新输入。',
  ),
})

const HINT = (t: (en: string, zh: string) => string) => ({
  none: t(
    'No token yet. Cards show only their keys until you connect one.',
    '还没有令牌。连接之前，卡片只显示编号。',
  ),
  set: t(
    'Your token is stored. Enter a new one to replace it.',
    '令牌已保存。输入新令牌即可替换。',
  ),
  unreadable: t(
    'Your stored token no longer works here: the Jira URL or the secret key changed. Enter it again.',
    '已保存的令牌在此已失效：Jira 地址或密钥已更改。请重新输入。',
  ),
})

const STAYS = (t: (en: string, zh: string) => string) =>
  t('It stays on the server and is never shown again.', '令牌保存在服务器上，之后不会再次显示。')

// Cards and searches go through the person's token, so open boards read again.
function useTokenChanged() {
  const queryClient = useQueryClient()
  return (next?: Tracker) => {
    if (next) {
      queryClient.setQueryData(['tracker'], next)
      didOnboarding('tracker')
    } else void queryClient.invalidateQueries({ queryKey: ['tracker'] })
    void queryClient.invalidateQueries({ queryKey: ['settings'] })
    void queryClient.invalidateQueries({ queryKey: ['board'] })
    void queryClient.invalidateQueries({ queryKey: ['refresh'] })
  }
}

function SourceTokenForm({ tracker, source }: { tracker: Tracker; source: TokenSourceForm }) {
  const t = useT()
  const [token, setToken] = useState('')
  const changed = useTokenChanged()
  const state = tracker.tokens[source.id] ?? 'none'
  const save = useMutation({
    mutationFn: () => saveTrackerToken(token.trim(), source.id),
    onSuccess: (next) => {
      setToken('')
      changed(next)
      toast.success(t('Token saved', '令牌已保存'))
    },
  })
  const remove = useMutation({
    mutationFn: () => removeTrackerToken(source.id),
    onSuccess: () => {
      changed()
      toast.success(t('Token removed', '令牌已移除'))
    },
    onError: toastError,
  })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate()
  }
  const field = `${source.id}-token`
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <p className="text-muted-foreground text-[13px]">
        {source.intro}{' '}
        <a
          href={source.guide}
          target="_blank"
          rel="noreferrer"
          className="text-primary underline-offset-2 hover:underline"
        >
          {source.guideLabel}
        </a>
      </p>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={field}>{source.label}</Label>
        <Input
          id={field}
          type="password"
          value={token}
          onChange={(event) => setToken(event.target.value)}
          autoComplete="off"
        />
        <p className="text-muted-foreground text-[13px]">
          {state === 'none' ? source.none : SOURCE_HINT(t)[state]} {STAYS(t)}
        </p>
      </div>
      {save.isError && <p className="text-destructive text-[13px]">{save.error.message}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" size="sm" disabled={save.isPending || !token.trim()}>
          {t('Save ', '保存')}
          {source.label}
        </Button>
        {state !== 'none' && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={remove.isPending}
            onClick={() => remove.mutate()}
          >
            {t('Remove ', '移除')}
            {source.label}
          </Button>
        )}
      </div>
    </form>
  )
}

function TokenForm({ tracker }: { tracker: Tracker }) {
  const t = useT()
  const cloud = tracker.kind === 'cloud'
  const jiraState = tracker.tokens.jira ?? 'none'
  const [token, setToken] = useState('')
  const [email, setEmail] = useState(tracker.email ?? '')
  const changed = useTokenChanged()
  const save = useMutation({
    mutationFn: () => saveTrackerToken(token.trim(), 'jira', cloud ? email.trim() : undefined),
    onSuccess: (next) => {
      setToken('')
      changed(next)
      toast.success(t('Token saved', '令牌已保存'))
    },
  })
  const remove = useMutation({
    mutationFn: () => removeTrackerToken(),
    onSuccess: () => {
      changed()
      toast.success(t('Token removed', '令牌已移除'))
    },
    onError: toastError,
  })
  const test = useMutation({
    mutationFn: () =>
      testJira({
        ...(token.trim() && { token: token.trim() }),
        ...(cloud && email.trim() && { email: email.trim() }),
      }),
  })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate()
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="tracker-url">{t('Jira URL', 'Jira 地址')}</Label>
        <Input id="tracker-url" value={tracker.base_url ?? ''} readOnly disabled />
        <p className="text-muted-foreground text-[13px]">
          {t('Set by an admin for everyone.', '由管理员为所有人设置。')}
        </p>
      </div>
      {cloud && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="tracker-email">
            {t('Atlassian account e-mail', 'Atlassian 账户邮箱')}
          </Label>
          <Input
            id="tracker-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            spellCheck={false}
          />
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="tracker-token">
          {cloud ? t('API token', 'API 令牌') : t('Personal access token', '个人访问令牌')}
        </Label>
        <Input
          id="tracker-token"
          type="password"
          value={token}
          onChange={(event) => setToken(event.target.value)}
          autoComplete="off"
        />
        <p className="text-muted-foreground text-[13px]">
          {HINT(t)[jiraState]} {STAYS(t)}
          {cloud && (
            <>
              {' '}
              <a
                href={ATLASSIAN_TOKENS}
                target="_blank"
                rel="noreferrer"
                className="text-primary underline-offset-2 hover:underline"
              >
                {t('Create an API token', '创建一个 API 令牌')}
              </a>
              {t(' without scopes.', '（不勾选任何权限范围）。')}
            </>
          )}
        </p>
      </div>
      {save.isError && <p className="text-destructive text-[13px]">{save.error.message}</p>}
      {test.isError && <p className="text-destructive text-[13px]">{test.error.message}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="submit"
          size="sm"
          disabled={save.isPending || !token.trim() || (cloud && !email.trim())}
        >
          {t('Save token', '保存令牌')}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={test.isPending || (!token.trim() && jiraState !== 'set')}
          onClick={() => test.mutate()}
        >
          {t('Test connection', '测试连接')}
        </Button>
        {jiraState !== 'none' && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={remove.isPending}
            onClick={() => remove.mutate()}
          >
            {t('Remove token', '移除令牌')}
          </Button>
        )}
        {test.isSuccess && (
          <span className="text-status-done-foreground text-[13px]">
            {t('Connected as {name}', '已连接，身份：{name}').replace('{name}', test.data.user)}
          </span>
        )}
      </div>
    </form>
  )
}

/** The remembered answers of the prefix dialog: where a bare key with each prefix goes. */
function KeyPrefixes({ provider }: { provider: string }) {
  // A bare key is the instance's tracker's or Linear's; a stored choice stays one of them.
  const t = useT()
  const options = (source: string) => [...new Set([provider, 'linear', source])]
  const queryClient = useQueryClient()
  const choices = useQuery({ queryKey: ['key-prefixes'], queryFn: getPrefixChoices })
  const change = useMutation({
    mutationFn: ({ prefix, source }: { prefix: string; source: string | null }) =>
      source ? choosePrefix(prefix, source) : forgetPrefix(prefix).then(() => null),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['key-prefixes'] }),
    onError: toastError,
  })
  const list = choices.data?.choices ?? []
  if (list.length === 0) return null
  return (
    <fieldset>
      <legend className="mb-2 font-medium">{t('Key prefixes', '编号前缀')}</legend>
      <p className="text-muted-foreground mb-3 text-[13px]">
        {t(
          'A bare key like ENG-12 goes to the tracker that knows its prefix. When two of yours know it, tiko asks once and remembers your answer here.',
          '像 ENG-12 这样的纯编号会发给认识该前缀的跟踪器。若你有两个跟踪器都认识它，tiko 会询问一次，并在此记住你的选择。',
        )}
      </p>
      <ul className="flex flex-col gap-2">
        {list.map(({ prefix, source }) => (
          <li key={prefix} className="flex items-center gap-2">
            <span className="w-24 truncate font-mono text-[13px]">{prefix}</span>
            <RadioGroup
              aria-label={t('Tracker for {prefix}', '{prefix} 对应的跟踪器').replace(
                '{prefix}',
                prefix,
              )}
              value={source}
              disabled={change.isPending}
              onValueChange={(option) => change.mutate({ prefix, source: option })}
              className="flex gap-4"
            >
              {options(source).map((option) => (
                <label
                  key={option}
                  className="flex cursor-pointer items-center gap-1.5 text-[13px]"
                >
                  <RadioGroupItem value={option} aria-label={sourceLabel(option)} />
                  <SourceMark source={option} />
                  {sourceLabel(option)}
                </label>
              ))}
            </RadioGroup>
            <Button
              size="sm"
              variant="ghost"
              className="ml-auto"
              disabled={change.isPending}
              onClick={() => change.mutate({ prefix, source: null })}
            >
              {t('Remove', '移除')}
            </Button>
          </li>
        ))}
      </ul>
    </fieldset>
  )
}

export function MyTracker() {
  const t = useT()
  const tracker = useQuery({ queryKey: ['tracker'], queryFn: getTracker })
  return (
    <div className="flex flex-col gap-5">
      <SectionHeader
        title={t('My tracker', '我的跟踪器')}
        description={t(
          'Your own tokens and accounts. Cards show you only what your access allows.',
          '你自己的令牌和账户。卡片只显示你有权查看的内容。',
        )}
      />
      {tracker.isPending && <p className="text-muted-foreground">{t('Loading…', '加载中……')}</p>}
      {tracker.isError && (
        <Alert variant="destructive">
          <AlertDescription>{tracker.error.message}</AlertDescription>
        </Alert>
      )}
      {tracker.data?.provider === 'demo' && (
        <p className="text-muted-foreground text-[13px]">
          {t('This tiko uses demo tasks, which need no token.', '此 tiko 使用演示任务，无需令牌。')}
        </p>
      )}
      {tracker.data?.provider === 'jira' && (
        <fieldset>
          <legend className="mb-2 font-medium">Jira</legend>
          {tracker.data.base_url ? (
            <TokenForm tracker={tracker.data} />
          ) : (
            <p className="text-muted-foreground text-[13px]">
              {t(
                'An admin sets the Jira URL in Task source first.',
                '请管理员先在“任务来源”中设置 Jira 地址。',
              )}
            </p>
          )}
        </fieldset>
      )}
      {tracker.data &&
        TOKEN_SOURCES.map((source) => (
          <fieldset key={source.id}>
            <legend className="mb-2 font-medium">{source.name}</legend>
            <SourceTokenForm tracker={tracker.data} source={source} />
          </fieldset>
        ))}
      {tracker.data && (
        <fieldset>
          <legend className="mb-2 font-medium">CalDAV</legend>
          <CalDavForm />
        </fieldset>
      )}
      {tracker.data && <KeyPrefixes provider={tracker.data.provider} />}
    </div>
  )
}
