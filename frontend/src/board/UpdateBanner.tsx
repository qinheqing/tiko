import { ShieldAlert, X } from 'lucide-react'
import { useState } from 'react'
import { useUpdate } from '@/api/update'
import { useVersion } from '@/api/version'
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { useT } from '@/lib/i18n'

const CLOSED_AT = 'tiko.securityBannerClosedAt'
const CLOSED_FOR_MS = 24 * 3600_000

function closedRecently(): boolean {
  try {
    return Date.now() - Number(localStorage.getItem(CLOSED_AT) ?? 0) < CLOSED_FOR_MS
  } catch {
    return false
  }
}

/** For the server admin: a security release stays in view until the instance is updated. */
export function UpdateBanner() {
  const t = useT()
  const info = useVersion().data
  const [closed, setClosed] = useState(closedRecently)
  // The progress of the update takes this place while it runs.
  const updating = useUpdate(true).data?.status?.state === 'running'
  if (info?.level !== 'security' || !info.latest || closed || updating) return null
  const close = () => {
    try {
      localStorage.setItem(CLOSED_AT, String(Date.now()))
    } catch {
      // Storage blocked: closed for this page only.
    }
    setClosed(true)
  }
  return (
    // A wrapper places it: the alert's own `relative` would win over a class passed to it.
    <div className="absolute bottom-16 left-4 z-10 w-80 max-w-[calc(100%-2rem)]">
      <Alert variant="destructive" className="shadow-md">
        <ShieldAlert />
        <AlertTitle>{t('Security update available', '有安全更新可用')}</AlertTitle>
        <AlertDescription>
          <span>
            {t(
              'Update to v{version} to get a security fix. ',
              '更新到 v{version} 以获取安全修复。',
            ).replace('{version}', info.latest.version)}
            <a href={info.latest.url} target="_blank" rel="noreferrer" className="underline">
              {t("See what's new", '查看更新内容')}
            </a>
          </span>
        </AlertDescription>
        <AlertAction>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={t('Remind me tomorrow', '明天再提醒我')}
            onClick={close}
          >
            <X />
          </Button>
        </AlertAction>
      </Alert>
    </div>
  )
}
