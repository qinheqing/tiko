import { useStore, useStoreApi } from '@xyflow/react'
import { useEffect, useRef } from 'react'
import { toast } from 'sonner'
import type { AppNode } from '@/canvas/types'
import { t } from '@/lib/i18n'
import { boardHref, clearElement, useAddressElement } from '@/lib/navigation'

// The element may be newer than the saved board: the live one gets this long to bring it.
const WAIT_MS = 1500

/** Copies the address of one element; where the browser offers no clipboard, shows it instead. */
export async function copyElementLink(board: string, element: string) {
  const link = new URL(boardHref(board, element), window.location.origin).href
  try {
    await navigator.clipboard.writeText(link)
    toast.success(t('Link copied', '链接已复制'), {
      description: t('It opens the board at this element.', '打开后会定位到画板中的这个元素。'),
    })
  } catch {
    // tiko opened by an IP address over HTTP has no clipboard.
    toast.error(t('Could not copy. Copy the link by hand:', '无法复制，请手动复制链接：'), {
      description: link,
      duration: 20_000,
    })
  }
}

/**
 * Moves the board once to the element its address names. True while there is one to move to, so
 * the board does not fit its content first. It waits until the board is `settled`: the flow is
 * made anew when the live connection opens the board for editing, and would lose the move.
 */
export function useElementLink(
  nodes: AppNode[],
  exists: (id: string) => boolean,
  { settled, synced }: { settled: boolean; synced: boolean },
  jump: (id: string, panZoom: unknown) => void,
): boolean {
  const target = useAddressElement()
  const ready = useStore((state) => state.panZoom !== null && state.width > 0)
  const store = useStoreApi()
  const move = (id: string) => {
    jump(id, store.getState().panZoom)
    clearElement()
  }
  const latest = useRef({ exists, move })
  useEffect(() => {
    latest.current = { exists, move }
  })
  useEffect(() => {
    if (!target || !ready || !settled || !latest.current.exists(target)) return
    // After the frame that drew the board, so the move starts from a laid out one.
    const frame = requestAnimationFrame(() => latest.current.move(target))
    return () => cancelAnimationFrame(frame)
  }, [target, ready, settled, nodes])
  // Apart from the check above: edits of others redraw the nodes and must not put this off.
  useEffect(() => {
    if (!target || !ready || !settled) return
    const timer = setTimeout(() => {
      // An arrow may have come without any change of the nodes.
      if (latest.current.exists(target)) return latest.current.move(target)
      toast(
        synced
          ? t(
              'The element this link points at is not on the board any more',
              '链接指向的元素已不在画板上',
            )
          : t(
              'The element this link points at is not in the last saved version of the board',
              '链接指向的元素不在画板最后保存的版本中',
            ),
      )
      clearElement()
    }, WAIT_MS)
    return () => clearTimeout(timer)
  }, [target, ready, settled, synced])
  return target !== null
}
