import { useContext, useEffect, useRef } from 'react'
import { toast } from 'sonner'
import { LockedContext } from '@/canvas/readonly'
import { t } from '@/lib/i18n'

// The toast is the only place the text is left in.
const KEPT_MS = 60_000

async function copyTyped(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success(t('Text copied', '文本已复制'))
  } catch {
    // tiko opened by an IP address over HTTP has no clipboard.
    toast(t('Copy your text by hand:', '请手动复制文本：'), {
      description: text,
      duration: KEPT_MS,
    })
  }
}

/**
 * Closes an open editor when someone locks its element: the text would not be saved. What was
 * typed can still be copied from the toast.
 */
export function useLockedOut(editing: boolean, draft: string, saved: string, close: () => void) {
  const locked = useContext(LockedContext)
  const latest = useRef({ draft, saved, close })
  useEffect(() => {
    latest.current = { draft, saved, close }
  })
  useEffect(() => {
    if (!editing || !locked) return
    const { draft: typed, saved: before, close: leave } = latest.current
    leave()
    if (typed === before) return
    toast(t('Locked while you were typing', '输入时元素被锁定'), {
      description: t('Your text is not saved.', '你输入的文字尚未保存。'),
      duration: KEPT_MS,
      action: { label: t('Copy text', '复制文本'), onClick: () => void copyTyped(typed) },
    })
  }, [editing, locked])
}
