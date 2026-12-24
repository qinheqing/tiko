import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getSettings, saveSettings, type SettingsChange } from '@/api/settings'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { useT } from '@/lib/i18n'
import { toastError } from '@/lib/toast'
import { Group, SectionHeader } from '@/settings/sections/Section'

export function Sharing() {
  const t = useT()
  const queryClient = useQueryClient()
  const settings = useQuery({ queryKey: ['settings'], queryFn: getSettings })
  const save = useMutation({
    mutationFn: (change: SettingsChange) => saveSettings(change),
    onSuccess: (saved) => queryClient.setQueryData(['settings'], saved),
    onError: toastError,
  })
  const live = settings.data?.api_keys_live
  return (
    <div className="flex flex-col gap-5">
      <SectionHeader
        title={t('Sharing', '共享')}
        description={t(
          'How boards can be shown outside this tiko.',
          '画板如何在此 tiko 之外展示。',
        )}
      />
      <Group title={t('Public links', '公开链接')}>
        <div className="flex items-center justify-between gap-4">
          <Label htmlFor="public-links">
            {t('Board owners can make a public link', '允许画板所有者创建公开链接')}
          </Label>
          <Switch
            id="public-links"
            checked={settings.data?.public_links ?? false}
            disabled={!settings.data || save.isPending}
            onCheckedChange={(allowed) => save.mutate({ public_links: allowed })}
          />
        </div>
        <p className="text-muted-foreground text-[13px]">
          {t(
            "Anyone with a board's link can view it without signing in. Tasks from your tracker show only their key. Switching this off stops every public link at once.",
            '任何拿到画板链接的人无需登录即可查看。来自跟踪器的任务只显示编号。关闭后所有公开链接立即失效。',
          )}
        </p>
      </Group>
      <Group title={t('API keys', 'API 密钥')}>
        <div className="flex items-center justify-between gap-4">
          <Label htmlFor="api-keys">
            {t(
              'Let people make API keys for scripts and AI agents',
              '允许成员为脚本和 AI 智能体创建 API 密钥',
            )}
          </Label>
          <Switch
            id="api-keys"
            checked={settings.data?.api_keys ?? false}
            disabled={!settings.data || save.isPending}
            onCheckedChange={(allowed) => save.mutate({ api_keys: allowed })}
          />
        </div>
        <p className="text-muted-foreground text-[13px]">
          {t(
            'A key reads the boards its owner can see, and what it reads leaves tiko through their script or agent. Switching this off stops every key at once; switching it on again restores them.',
            '密钥可读取其所有者可见的画板，读到的内容会经由对方的脚本或智能体离开 tiko。关闭后所有密钥立即失效；重新开启后会恢复。',
          )}
          {live != null &&
            ` ${
              live === 1
                ? t('1 key in use.', '1 个密钥正在使用。')
                : t('{n} keys in use.', '{n} 个密钥正在使用。').replace('{n}', String(live))
            }`}
        </p>
        <div className="flex items-center justify-between gap-4">
          <Label htmlFor="full-keys">
            {t("Keys may change and remove everyone's work", '允许密钥修改和删除所有人的内容')}
          </Label>
          <Switch
            id="full-keys"
            checked={settings.data?.full_keys ?? false}
            disabled={!settings.data || !settings.data.api_keys || save.isPending}
            onCheckedChange={(allowed) => save.mutate({ full_keys: allowed })}
          />
        </div>
        <p className="text-muted-foreground text-[13px]">
          {t(
            'A key with full access rewrites and removes what people made on boards its owner can edit. tiko saves a copy of the board before it does, and the board can go back to it.',
            '拥有完全访问权限的密钥可以改写和删除其所有者可编辑的画板上他人创建的内容。tiko 会先保存画板副本，之后可恢复到该副本。',
          )}
        </p>
      </Group>
    </div>
  )
}
