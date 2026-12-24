import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { startUpdate, useUpdate, type UpdateInfo } from '@/api/update'
import type { VersionInfo } from '@/api/version'
import {
  reload,
  UpdateSteps,
  useNewBuildServed,
  watchedUpdate,
  watchUpdate,
} from '@/board/UpdateProgress'
import { Button } from '@/components/ui/button'
import { useT } from '@/lib/i18n'
import { toastError } from '@/lib/toast'
import { Scroller } from '@/components/Scroller'

const PLATFORM = { railway: 'Railway', render: 'Render' }
const INSTALLERS = [
  ['Linux, macOS', 'curl -fsSL https://tiko.run/install.sh | sh'],
  ['Windows', 'irm https://tiko.run/install.ps1 | iex'],
]
const INSTALLER_GUIDE = 'https://docs.tiko.run/updates/#when-a-release-needs-the-installer'

function NeedsInstaller({ version }: { version: string }) {
  const t = useT()
  return (
    <div className="flex flex-col gap-1.5">
      <span>
        {t(
          'v{version} cannot be installed with one click. Run the installer again on the server; your boards stay. ',
          'v{version} 无法一键安装。请在服务器上重新运行安装脚本；你的画板会保留。',
        ).replace('{version}', version)}
        <a href={INSTALLER_GUIDE} target="_blank" rel="noreferrer" className="text-primary">
          {t('How it works', '操作方法')}
        </a>
      </span>
      {INSTALLERS.map(([system, command]) => (
        <div key={system} className="flex flex-col">
          <span className="text-muted-foreground">{system}</span>
          <code className="font-mono text-[11px] select-all">{command}</code>
        </div>
      ))}
    </div>
  )
}

function Failed({ status }: { status: NonNullable<UpdateInfo['status']> }) {
  const t = useT()
  return (
    <div className="text-destructive flex flex-col gap-0.5">
      <span>
        {t('The last update failed: {error}', '上次更新失败：{error}').replace(
          '{error}',
          status.error ?? '',
        )}
      </span>
      {status.log.length > 0 && (
        <details className="text-muted-foreground">
          <summary className="cursor-pointer">{t('Log', '日志')}</summary>
          <Scroller viewportClassName="max-h-32">
            <pre className="font-mono text-[11px] whitespace-pre-wrap">{status.log.join('\n')}</pre>
          </Scroller>
        </details>
      )}
    </div>
  )
}

/** The way to update from About: the button for an admin, or what to do instead. */
export function UpdateAction({ info, admin }: { info: VersionInfo; admin: boolean }) {
  const t = useT()
  const queryClient = useQueryClient()
  const query = useUpdate(true)
  const update = query.data
  const [confirming, setConfirming] = useState(false)
  const start = useMutation({
    mutationFn: startUpdate,
    onSuccess: (fresh) => queryClient.setQueryData(['update'], fresh),
    onError: toastError,
  })
  const status = update?.status
  // Only an update this page saw running ends in a reload; an older finished one is history.
  const updating =
    status?.state === 'running' || (status?.state === 'done' && status.target === watchedUpdate())
  // The API is down while it restarts, so the last answer stays and the request fails.
  const restarting =
    updating && (query.isError || status?.step === 'restart' || status?.state === 'done')
  // The updater reports done only after it cleans up; the new page is there before that.
  const served = useNewBuildServed(restarting)
  const runningTarget = status?.state === 'running' ? status.target : null
  useEffect(() => {
    if (runningTarget) watchUpdate(runningTarget)
  }, [runningTarget])
  if (!update) return null
  if (status && updating) {
    if (served || status.state === 'done') {
      return (
        <div role="status" className="flex flex-col gap-1.5">
          <span>
            {t('v{version} is ready.', 'v{version} 已就绪。').replace(
              '{version}',
              status.target ?? '',
            )}
          </span>
          <Button size="sm" className="self-start" onClick={reload}>
            {t('Reload', '重新加载')}
          </Button>
        </div>
      )
    }
    return (
      <div role="status" className="flex flex-col gap-1.5">
        <span>
          {t('Updating to v{version}…', '正在更新到 v{version}……').replace(
            '{version}',
            status.target ?? '',
          )}
        </span>
        <UpdateSteps status={status} restarting={restarting} />
      </div>
    )
  }
  if (!admin)
    return (
      <span className="text-muted-foreground">
        {t('Ask the server admin to update.', '请让服务器管理员执行更新。')}
      </span>
    )
  if (!update.available) {
    return (
      <span className="text-muted-foreground">
        {update.hosting
          ? t('Redeploy tiko on {host} to update.', '在 {host} 上重新部署 tiko 即可更新。').replace(
              '{host}',
              PLATFORM[update.hosting] ?? '',
            )
          : t('Run the installer again to update.', '重新运行安装脚本即可更新。')}
      </span>
    )
  }
  if (info.installer) {
    const marked = info.newer.find((release) => release.installer) ?? info.latest
    return <NeedsInstaller version={marked?.version ?? ''} />
  }
  const breaking = info.newer.filter((release) => release.level === 'breaking')
  return (
    <div className="flex flex-col gap-1.5">
      {status?.state === 'failed' && <Failed status={status} />}
      {confirming ? (
        <div className="flex flex-col gap-1.5">
          <span>
            {breaking.length === 1 ? (
              <>
                {t(
                  'v{version} changes how something works. ',
                  'v{version} 改变了部分功能的工作方式。',
                ).replace('{version}', breaking[0].version)}
                <a href={breaking[0].url} target="_blank" rel="noreferrer" className="text-primary">
                  {t('Read the notes', '阅读说明')}
                </a>{' '}
                {t('before you update.', '后再更新。')}
              </>
            ) : (
              t(
                'Some of these releases change how something works. Read their notes before you update.',
                '其中部分版本改变了部分功能的工作方式。请在更新前阅读其说明。',
              )
            )}
          </span>
          <div className="flex gap-1.5">
            <Button size="sm" disabled={start.isPending} onClick={() => start.mutate()}>
              {t('Update anyway', '仍要更新')}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>
              {t('Cancel', '取消')}
            </Button>
          </div>
        </div>
      ) : (
        <Button
          size="sm"
          className="self-start"
          disabled={start.isPending}
          onClick={() => (breaking.length ? setConfirming(true) : start.mutate())}
        >
          {t('Update now', '立即更新')}
        </Button>
      )}
    </div>
  )
}
