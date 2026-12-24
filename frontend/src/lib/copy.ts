import { toast } from 'sonner'
import { t } from '@/lib/i18n'
import { ERROR_MS } from '@/lib/toast'

/**
 * Copies a link, or another `what` such as a key, shown in `field`; true when it reached the
 * clipboard. Browsers offer the clipboard only on HTTPS and localhost, so tiko opened by an IP
 * address over HTTP gets the text selected and a hint to copy it by hand.
 */
const WHAT: Record<string, string> = { link: '链接', key: '密钥', secret: '密钥' }

export async function copyLink(text: string, field: HTMLInputElement | null, what = 'link') {
  try {
    if (!navigator.clipboard) throw new Error('no clipboard')
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    field?.focus()
    field?.select()
    toast.error(
      t(
        `Could not copy. The ${what} is selected: copy it by hand.`,
        `无法复制。已选中${WHAT[what] ?? what}，请手动复制。`,
      ),
      { duration: ERROR_MS },
    )
    return false
  }
}
