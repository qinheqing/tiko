import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { daysLeft, listApiKeys } from '@/api/apiKeys'
import { changePassword, signOutEverywhere, type Me } from '@/api/auth'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useT } from '@/lib/i18n'
import { toastError } from '@/lib/toast'
import { Group, SectionHeader } from '@/settings/sections/Section'
import { openSettings } from '@/settings/store'

// A changed password keeps the person's API keys, so the toast says how many still work.
async function liveKeys() {
  return listApiKeys()
    .then(({ keys }) => keys.filter((key) => daysLeft(key) > 0).length)
    .catch(() => 0)
}

function PasswordForm({ username }: { username: string }) {
  const t = useT()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const change = useMutation({
    mutationFn: () => changePassword({ current, new: next }),
    onSuccess: async () => {
      setCurrent('')
      setNext('')
      const live = await liveKeys()
      toast.success(
        t('Password changed', '密码已更改'),
        live > 0
          ? {
              description:
                live === 1
                  ? t('1 API key stays active.', '1 个 API 密钥仍然有效。')
                  : t('{n} API keys stay active.', '{n} 个 API 密钥仍然有效。').replace(
                      '{n}',
                      String(live),
                    ),
              action: {
                label: t('Review keys', '查看密钥'),
                onClick: () => openSettings('api-keys'),
              },
            }
          : undefined,
      )
    },
  })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    change.mutate()
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      {/* Lets password managers file the new password under the right account. */}
      <input type="text" value={username} autoComplete="username" readOnly hidden />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="password-current">{t('Current password', '当前密码')}</Label>
        <Input
          id="password-current"
          type="password"
          autoComplete="current-password"
          value={current}
          onChange={(event) => setCurrent(event.target.value)}
          maxLength={1024}
          required
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="password-new">{t('New password', '新密码')}</Label>
        <Input
          id="password-new"
          type="password"
          autoComplete="new-password"
          value={next}
          onChange={(event) => setNext(event.target.value)}
          minLength={10}
          maxLength={1024}
          required
        />
        <p className="text-muted-foreground text-[13px]">
          {t(
            'At least 10 characters. Your other devices are signed out.',
            '至少 10 个字符。你的其他设备将退出登录。',
          )}
        </p>
      </div>
      {change.isError && <p className="text-destructive text-[13px]">{change.error.message}</p>}
      <div>
        <Button type="submit" size="sm" disabled={change.isPending}>
          {t('Change password', '更改密码')}
        </Button>
      </div>
    </form>
  )
}

export function Security({ me }: { me: Me }) {
  const t = useT()
  // A reload drops every cached board and task along with the session.
  const everywhere = useMutation({
    mutationFn: signOutEverywhere,
    onSuccess: () => window.location.reload(),
    onError: toastError,
  })
  return (
    <div className="flex flex-col gap-5">
      <SectionHeader
        title={t('Security', '安全')}
        description={t('Your password and where you are signed in.', '你的密码与登录会话。')}
      />
      <PasswordForm username={me.username} />
      <Group title={t('Sessions', '登录会话')}>
        <p className="text-muted-foreground text-[13px]">
          {t(
            'A sign-in lasts 30 days in each browser. Lost a device? Sign out of all of them, this one included. This also ends your API keys.',
            '每次登录在各个浏览器中有效 30 天。设备丢了？可在所有设备上退出登录，包括这一台。这也会同时作废你的 API 密钥。',
          )}
        </p>
        <div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => everywhere.mutate()}
            disabled={everywhere.isPending}
          >
            {t('Sign out everywhere', '在所有设备退出登录')}
          </Button>
        </div>
      </Group>
    </div>
  )
}
