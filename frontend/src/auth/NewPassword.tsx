import { useMutation } from '@tanstack/react-query'
import { KeyRound } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { changePassword, signOut } from '@/api/auth'
import { ApiError } from '@/api/client'
import { Emblem } from '@/components/Emblem'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useT } from '@/lib/i18n'

// The password just typed on the sign-in screen, kept in memory only, so the first admin is
// not asked for it twice. A reload forgets it and the form asks for it.
let signedInWith: string | null = null

export function rememberSignIn(password: string) {
  signedInWith = password
}

function message(error: Error, t: (en: string, zh: string) => string) {
  if (error instanceof ApiError && error.code === 'invalid_credentials')
    return t('The current password is wrong.', '当前密码错误。')
  return error.message
}

/** The first admin's only screen until they replace the password from the log or a file. */
export function NewPassword({ username, onDone }: { username: string; onDone: () => void }) {
  const t = useT()
  const [current, setCurrent] = useState(signedInWith ?? '')
  const askCurrent = signedInWith === null
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const change = useMutation({
    mutationFn: () => changePassword({ current, new: next }),
    onSuccess: () => {
      signedInWith = null
      onDone()
    },
  })
  const leave = useMutation({ mutationFn: signOut, onSettled: onDone })
  const mismatch = again.length > 0 && again !== next
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!mismatch) change.mutate()
  }
  return (
    <form
      onSubmit={submit}
      className="absolute top-1/2 left-1/2 flex w-80 -translate-x-1/2 -translate-y-1/2 flex-col gap-3"
    >
      <p className="flex items-center gap-2 text-[18px] font-semibold tracking-[-0.03em]">
        <Emblem className="size-6" />
        tiko
      </p>
      <div className="flex flex-col gap-1">
        <h2 className="text-[15px] font-medium">
          {t('Set your own password', '设置你自己的密码')}
        </h2>
        <p className="text-muted-foreground text-[13px]">
          {t(
            'The password you signed in with sits in a log, a file or a hosting variable. Pick a new one to open tiko.',
            '你刚用来登录的密码保存在日志、文件或托管环境变量中。请设置一个新密码来打开 tiko。',
          )}
        </p>
      </div>
      {/* Lets password managers file the new password under the right account. */}
      <input type="text" value={username} autoComplete="username" readOnly hidden />
      {askCurrent && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="first-current">{t('Current password', '当前密码')}</Label>
          <Input
            id="first-current"
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={(event) => {
              setCurrent(event.target.value)
              change.reset()
            }}
            maxLength={1024}
            required
            autoFocus
          />
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="first-new">{t('New password', '新密码')}</Label>
        <Input
          id="first-new"
          type="password"
          autoComplete="new-password"
          value={next}
          onChange={(event) => {
            setNext(event.target.value)
            change.reset()
          }}
          minLength={10}
          maxLength={1024}
          required
          autoFocus={!askCurrent}
        />
        <p className="text-muted-foreground text-[13px]">
          {t('At least 10 characters.', '至少 10 个字符。')}
        </p>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="first-again">{t('Repeat the new password', '再次输入新密码')}</Label>
        <Input
          id="first-again"
          type="password"
          autoComplete="new-password"
          value={again}
          onChange={(event) => {
            setAgain(event.target.value)
            change.reset()
          }}
          maxLength={1024}
          required
          aria-invalid={mismatch || undefined}
        />
        {mismatch && (
          <p className="text-destructive text-[13px]">
            {t('The passwords do not match.', '两次输入的密码不一致。')}
          </p>
        )}
      </div>
      <Button type="submit" disabled={change.isPending || mismatch || !next || !again}>
        <KeyRound strokeWidth={1.75} />
        {t('Set password', '设置密码')}
      </Button>
      {change.isError && <p className="text-destructive text-sm">{message(change.error, t)}</p>}
      <Button
        type="button"
        variant="link"
        className="text-muted-foreground h-auto self-center p-0 text-[13px]"
        onClick={() => leave.mutate()}
        disabled={leave.isPending}
      >
        {t('Sign out', '退出登录')}
      </Button>
    </form>
  )
}
