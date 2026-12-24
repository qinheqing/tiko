import { useMutation } from '@tanstack/react-query'
import { Play } from 'lucide-react'
import { ApiError } from '@/api/client'
import { startDemo } from '@/api/auth'
import { Emblem } from '@/components/Emblem'
import { Button } from '@/components/ui/button'
import { useT } from '@/lib/i18n'

function message(error: Error, t: (en: string, zh: string) => string) {
  if (error instanceof ApiError && error.code === 'too_many_attempts') {
    const minutes = Math.ceil((error.retryAfter ?? 60) / 60)
    return t(
      'Too many demos from this address. Try again in {n} min.',
      '此地址申请的演示过多，请在 {n} 分钟后重试。',
    ).replace('{n}', String(minutes))
  }
  return error.message
}

/** The demo page: one button to a board of your own, the sign-in form a link away. */
export function DemoStart({ onStarted }: { onStarted: () => void }) {
  const t = useT()
  const start = useMutation({ mutationFn: startDemo, onSuccess: onStarted })
  return (
    <div className="absolute top-1/2 left-1/2 flex w-80 -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-3 text-center">
      <p className="flex items-center gap-2 text-[18px] font-semibold tracking-[-0.03em]">
        <Emblem className="size-6" />
        tiko
      </p>
      <p className="text-muted-foreground text-[14px]">
        {t('Infinite canvas for your tasks', '任务的无限画布')}
      </p>
      <Button className="mt-2 w-full" disabled={start.isPending} onClick={() => start.mutate()}>
        <Play strokeWidth={1.75} />
        {t('Try the demo', '试用演示')}
      </Button>
      <p className="text-muted-foreground text-[13px]">
        {t(
          'No account needed. Only you see your board; it is deleted after 7 days without a visit. Keep real work data out of the demo.',
          '无需注册账户。画板仅你自己可见，连续 7 天未访问会被删除。请勿在演示中放入真实工作数据。',
        )}
      </p>
      {start.isError && <p className="text-destructive text-sm">{message(start.error, t)}</p>}
      <p className="text-muted-foreground mt-2 text-[13px]">
        {t('Already have an account?', '已有账户？')}{' '}
        <Button asChild variant="link" className="h-auto p-0 text-[13px]">
          <a href="/">{t('Sign in', '登录')}</a>
        </Button>
      </p>
    </div>
  )
}
