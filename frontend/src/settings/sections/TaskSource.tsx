import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDown } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import {
  getJiraDateFields,
  getJiraLinkTypes,
  getSettings,
  saveSettings,
  type Settings,
} from '@/api/settings'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { SectionHeader } from '@/settings/sections/Section'
import { useT } from '@/lib/i18n'
import { TypeIcons } from '@/settings/sections/TypeIcons'
import { openSettings } from '@/settings/store'

function ServerNote({ name }: { name: string }) {
  const t = useT()
  return (
    <p className="text-muted-foreground text-[13px]">
      {t('Set by the server with', '由服务器通过')}{' '}
      <code className="font-mono text-[12px]">{name}</code>
      {t('.', '。')}
    </p>
  )
}

// Radix radio items need a non-empty value; the API takes an empty one for Auto.
const AUTO = 'auto'

/** The Jira field a task's start is read from: Auto, or one of the site's date fields. */
function StartField({
  site,
  value,
  onChange,
}: {
  site: string
  value: string
  onChange: (id: string) => void
}) {
  const t = useT()
  // Kept per site, so fields of a site left a moment ago are never offered for the new one.
  const fields = useQuery({ queryKey: ['jira-date-fields', site], queryFn: getJiraDateFields })
  const chosen = fields.data?.find((field) => field.id === value)
  return (
    <div className="flex flex-col gap-1.5">
      <Label id="start-field-label">{t('Start date field', '开始日期字段')}</Label>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            className="w-fit"
            aria-labelledby="start-field-label start-field-value"
          >
            <span id="start-field-value">
              {value ? (chosen?.name ?? value) : t('Auto', '自动')}
            </span>
            <ChevronDown strokeWidth={1.75} />
          </Button>
        </DropdownMenuTrigger>
        {/* A site may list dozens of date fields with long names: a fixed width, one line each,
            and a scroll within the screen. */}
        <DropdownMenuContent
          align="start"
          collisionPadding={8}
          className="max-h-[min(var(--radix-dropdown-menu-content-available-height),22rem)] w-80 overflow-y-auto"
        >
          <DropdownMenuRadioGroup
            value={value || AUTO}
            onValueChange={(id) => onChange(id === AUTO ? '' : id)}
          >
            <DropdownMenuRadioItem value={AUTO}>{t('Auto', '自动')}</DropdownMenuRadioItem>
            {fields.data?.map((field) => (
              <DropdownMenuRadioItem key={field.id} value={field.id} title={field.name}>
                <span className="min-w-0 flex-1 truncate">{field.name}</span>
                <span className="text-muted-foreground shrink-0 pl-3 font-mono text-[11px]">
                  {field.id}
                </span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <p className="text-muted-foreground text-[13px]">
        {t(
          'Auto takes the first filled field named Start date or Target start, so projects that use either work. Due dates always come from Due date.',
          '“自动”会取 Start date 或 Target start 中第一个已填写的字段，因此两种用法都能工作。截止日期始终取自 Due date。',
        )}
        {fields.isError &&
          ' ' +
            t(
              'Connect your own token in My tracker to pick another field.',
              '请在“我的跟踪器”中连接你自己的令牌，以选择其他字段。',
            )}
      </p>
    </div>
  )
}

/** Jira link directions whose tasks come as children when a task is added to a Gantt. */
function ChildLinks({
  site,
  value,
  onChange,
}: {
  site: string
  value: string[]
  onChange: (ids: string[]) => void
}) {
  const t = useT()
  const types = useQuery({ queryKey: ['jira-link-types', site], queryFn: getJiraLinkTypes })
  const names = new Map(types.data?.map((type) => [type.id, type.name]))
  const shown = value.map((id) => names.get(id) ?? id).join(', ')
  return (
    <div className="flex flex-col gap-1.5">
      <Label id="child-links-label">{t('Links that count as children', '视为子任务的链接')}</Label>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            className="w-fit max-w-full"
            aria-labelledby="child-links-label child-links-value"
          >
            <span id="child-links-value" className="truncate">
              {shown || t('None', '无')}
            </span>
            <ChevronDown strokeWidth={1.75} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          collisionPadding={8}
          className="max-h-[min(var(--radix-dropdown-menu-content-available-height),22rem)] w-80 overflow-y-auto"
        >
          {[
            ...(types.data ?? []),
            // A saved type Jira no longer lists stays here by its id, so it can be removed.
            ...(types.data
              ? value.filter((id) => !names.has(id)).map((id) => ({ id, name: id }))
              : []),
          ].map((type) => {
            const on = value.includes(type.id)
            return (
              <DropdownMenuCheckboxItem
                key={type.id}
                checked={on}
                disabled={!on && value.length >= 10}
                title={type.name}
                onSelect={(event) => event.preventDefault()}
                onCheckedChange={() =>
                  onChange(on ? value.filter((id) => id !== type.id) : [...value, type.id])
                }
              >
                <span className="min-w-0 flex-1 truncate">{type.name}</span>
              </DropdownMenuCheckboxItem>
            )
          })}
        </DropdownMenuContent>
      </DropdownMenu>
      <p className="text-muted-foreground text-[13px]">
        {t(
          'A task linked this way comes under its task when it is added to a Gantt, like a child issue.',
          '以这种方式链接的任务添加到甘特图时会排在其所属任务之下，如同子任务。',
        )}
        {types.isError &&
          ' ' +
            t(
              'Connect your own token in My tracker to pick link types.',
              '请在“我的跟踪器”中连接你自己的令牌，以选择链接类型。',
            )}
      </p>
    </div>
  )
}

function TaskSourceForm({ settings }: { settings: Settings }) {
  const t = useT()
  const providerLocked = settings.locked.includes('provider')
  const urlLocked = settings.locked.includes('jira_base_url')
  const queryClient = useQueryClient()
  const [provider, setProvider] = useState(settings.provider)
  const [baseUrl, setBaseUrl] = useState(settings.jira.base_url ?? '')
  const [intervalS, setIntervalS] = useState(String(settings.refresh_interval_s))
  const [startField, setStartField] = useState(settings.jira.start_field ?? '')
  const [childLinks, setChildLinks] = useState(settings.jira.child_links)
  // A field belongs to the site it was read from: shown for the saved URL only.
  const sameSite =
    provider === 'jira' && !!settings.jira.base_url && baseUrl.trim() === settings.jira.base_url

  const save = useMutation({
    mutationFn: () =>
      saveSettings({
        provider,
        refresh_interval_s: Number(intervalS),
        ...(baseUrl.trim() && { jira: { base_url: baseUrl.trim() } }),
        ...(sameSite && { jira_start_field: startField, jira_child_links: childLinks }),
      }),
    onSuccess: (saved) => {
      queryClient.setQueryData(['settings'], saved)
      // A new site clears the choice on the server; the form follows, so a later save keeps it.
      setStartField(saved.jira.start_field ?? '')
      setChildLinks(saved.jira.child_links)
      // Cards resolve through the selected provider, so re-read open boards.
      void queryClient.invalidateQueries({ queryKey: ['board'] })
      void queryClient.invalidateQueries({ queryKey: ['refresh'] })
      void queryClient.invalidateQueries({ queryKey: ['tracker'] })
      toast.success(t('Settings saved', '设置已保存'))
    },
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate()
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-medium">{t('Source', '来源')}</legend>
        <RadioGroup
          value={provider}
          onValueChange={(value) => setProvider(value as Settings['provider'])}
          disabled={providerLocked}
        >
          <div className="flex items-center gap-2">
            <RadioGroupItem value="demo" id="provider-demo" />
            <Label htmlFor="provider-demo">
              {t('Demo tasks (DEMO-1 to DEMO-12)', '演示任务（DEMO-1 至 DEMO-12）')}
            </Label>
          </div>
          <div className="flex items-center gap-2">
            <RadioGroupItem value="jira" id="provider-jira" />
            <Label htmlFor="provider-jira">
              {t('Jira Cloud, Data Center or Server', 'Jira Cloud、Data Center 或 Server')}
            </Label>
          </div>
        </RadioGroup>
        {providerLocked && <ServerNote name="TIKO_TRACKER" />}
      </fieldset>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="refresh-interval">{t('Refresh every, seconds', '刷新间隔（秒）')}</Label>
        <Input
          id="refresh-interval"
          type="number"
          min={30}
          max={300}
          step={5}
          required
          value={intervalS}
          onChange={(event) => setIntervalS(event.target.value)}
          className="w-28"
        />
        <p className="text-muted-foreground text-[13px]">
          {t(
            '30 to 300. One request to Jira per open board each time.',
            '30 至 300。每次刷新向 Jira 发送请求，每个打开的画板一次。',
          )}
        </p>
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 font-medium">Jira</legend>
        {!settings.secret_key_configured && (
          <Alert>
            <AlertDescription>
              {t(
                'Set TIKO_SECRET_KEY in .env and restart tiko so people can store their tokens.',
                '请在 .env 中设置 TIKO_SECRET_KEY 并重启 tiko，这样大家才能保存自己的令牌。',
              )}
            </AlertDescription>
          </Alert>
        )}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="jira-url">{t('Base URL', '基础地址')}</Label>
          <Input
            id="jira-url"
            type="url"
            value={baseUrl}
            onChange={(event) => setBaseUrl(event.target.value)}
            placeholder="https://jira.example.com"
            autoComplete="off"
            spellCheck={false}
            readOnly={urlLocked}
            disabled={urlLocked}
          />
          {urlLocked && <ServerNote name="JIRA_BASE_URL" />}
          {settings.jira.kind && baseUrl.trim() === settings.jira.base_url && (
            <p className="text-muted-foreground text-[13px]">
              {settings.jira.kind === 'cloud'
                ? t('Jira Cloud, as the site reports.', 'Jira Cloud（站点自报）')
                : t(
                    'Jira Data Center or Server, as the site reports.',
                    'Jira Data Center 或 Server（站点自报）',
                  )}
            </p>
          )}
        </div>
        <p className="text-muted-foreground text-[13px]">
          {t('Each person connects their own token in', '每个人在')}{' '}
          <button
            type="button"
            className="text-primary hover:underline"
            onClick={() => openSettings('tracker')}
          >
            {t('My tracker', '我的跟踪器')}
          </button>
          {t(
            ', so cards show what their own Jira access allows. Moving to another URL asks everyone to enter their token again.',
            '中连接自己的令牌，因此卡片只显示其 Jira 权限允许查看的内容。更换地址后，所有人都需要重新输入令牌。',
          )}
        </p>
        {sameSite && (
          <StartField
            site={settings.jira.base_url ?? ''}
            value={startField}
            onChange={setStartField}
          />
        )}
        {sameSite && (
          <ChildLinks
            site={settings.jira.base_url ?? ''}
            value={childLinks}
            onChange={setChildLinks}
          />
        )}
      </fieldset>

      {save.isError && (
        <Alert variant="destructive">
          <AlertDescription>{save.error.message}</AlertDescription>
        </Alert>
      )}
      <div>
        <Button type="submit" size="sm" disabled={save.isPending}>
          {t('Save settings', '保存设置')}
        </Button>
      </div>
    </form>
  )
}

export function TaskSource() {
  const t = useT()
  const settings = useQuery({ queryKey: ['settings'], queryFn: getSettings })
  return (
    <div className="flex flex-col gap-5">
      <SectionHeader
        title={t('Task source', '任务来源')}
        description={t(
          'Where cards get their task data, for everyone on this tiko.',
          '卡片从哪里获取任务数据，对此 tiko 的所有人生效。',
        )}
      />
      {settings.isPending && <p className="text-muted-foreground">{t('Loading…', '加载中……')}</p>}
      {settings.isError && (
        <Alert variant="destructive">
          <AlertDescription>{settings.error.message}</AlertDescription>
        </Alert>
      )}
      {settings.isSuccess && <TaskSourceForm settings={settings.data} />}
      {settings.isSuccess && <TypeIcons settings={settings.data} />}
    </div>
  )
}
