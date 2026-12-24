import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { getPrivacy, savePrivacy } from '@/api/privacy'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { useT } from '@/lib/i18n'
import { toastError } from '@/lib/toast'
import { Group, SectionHeader } from '@/settings/sections/Section'
import { Scroller } from '@/components/Scroller'

const USAGE_STATS_GUIDE = 'https://docs.tiko.run/privacy/'

export function Privacy() {
  const t = useT()
  const queryClient = useQueryClient()
  const privacy = useQuery({ queryKey: ['privacy'], queryFn: getPrivacy })
  const [shown, setShown] = useState(false)
  const save = useMutation({
    mutationFn: savePrivacy,
    onSuccess: (saved) => queryClient.setQueryData(['privacy'], saved),
    onError: toastError,
  })
  const locked = privacy.data?.locked.includes('usage_stats') ?? false
  const errorsLocked = privacy.data?.locked.includes('error_reports') ?? false
  return (
    <div className="flex flex-col gap-5">
      <SectionHeader
        title={t('Privacy', '隐私')}
        description={t('What this tiko sends about itself.', '此 tiko 会向外发送哪些自身信息。')}
      />
      <Group title={t('Usage stats', '使用统计')}>
        <div className="flex items-center justify-between gap-4">
          <Label htmlFor="usage-stats">{t('Send daily usage counts', '发送每日使用统计')}</Label>
          <Switch
            id="usage-stats"
            checked={privacy.data?.usage_stats ?? false}
            disabled={!privacy.data || locked || save.isPending}
            onCheckedChange={(on) => save.mutate({ usage_stats: on })}
          />
        </div>
        <p className="text-muted-foreground text-[13px]">
          {t(
            'Once a day: the version, how tiko runs, the kinds of trackers and the number of people and boards as ranges. No names, board contents, tasks or addresses. It shows us how many instances run and what to support first.',
            '每天一次：版本、tiko 的运行方式、跟踪器类型，以及以区间表示的成员和画板数量。不含姓名、画板内容、任务或地址。它让我们了解有多少实例在运行，以及应优先支持什么。',
          )}{' '}
          <a
            className="text-foreground underline underline-offset-2"
            href={USAGE_STATS_GUIDE}
            target="_blank"
            rel="noreferrer"
          >
            {t('Every field', '全部字段')}
          </a>
        </p>
        {locked && (
          <p className="text-muted-foreground text-[13px]">
            {t('Set by the server with', '由服务器通过')}{' '}
            <code className="font-mono text-[12px]">TIKO_USAGE_STATS</code>
            {t('.', '。')}
          </p>
        )}
        <div>
          <Button variant="outline" size="sm" onClick={() => setShown((open) => !open)}>
            {shown
              ? t('Hide what is sent', '隐藏发送内容')
              : t('Show what is sent', '查看发送内容')}
          </Button>
        </div>
        {shown && privacy.data && (
          <Scroller className="bg-muted rounded-md">
            <pre aria-label={t('Next ping', '下次上报')} className="p-3 font-mono text-[12px]">
              {JSON.stringify(privacy.data.next_ping, null, 2)}
            </pre>
          </Scroller>
        )}
      </Group>
      {privacy.data?.error_reports_available && (
        <Group title={t('Error reports', '错误报告')}>
          <div className="flex items-center justify-between gap-4">
            <Label htmlFor="error-reports">{t('Send error reports', '发送错误报告')}</Label>
            <Switch
              id="error-reports"
              checked={privacy.data.error_reports}
              disabled={errorsLocked || save.isPending}
              onCheckedChange={(on) => save.mutate({ error_reports: on })}
            />
          </div>
          <p className="text-muted-foreground text-[13px]">
            {t(
              "When something breaks: the error type, the lines of tiko's code it came through and the version. No error text, addresses, people or board contents. Open pages start or stop sending after a reload.",
              '出现故障时：错误类型、经过的 tiko 代码行以及版本。不含错误文本、地址、成员或画板内容。已打开的页面在刷新后开始或停止发送。',
            )}{' '}
            <a
              className="text-foreground underline underline-offset-2"
              href={USAGE_STATS_GUIDE + '#error-reports'}
              target="_blank"
              rel="noreferrer"
            >
              {t('What is sent', '发送内容')}
            </a>
          </p>
          {errorsLocked && (
            <p className="text-muted-foreground text-[13px]">
              {t('Set by the server with', '由服务器通过')}{' '}
              <code className="font-mono text-[12px]">TIKO_ERROR_REPORTS</code>
              {t('.', '。')}
            </p>
          )}
        </Group>
      )}
    </div>
  )
}
