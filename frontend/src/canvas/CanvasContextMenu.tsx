import {
  AlarmClock,
  Code,
  Frame,
  ImagePlus,
  Link,
  Lock,
  LockOpen,
  Maximize2,
  Minimize2,
  StickyNote,
  TicketPlus,
  Trash2,
  Type,
} from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import type { XYPosition } from '@xyflow/react'
import type { Task } from '@/api/tasks'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover'
import { keepOpenWhileSuggesting } from '@/canvas/JqlInput'
import { keepOpenWhileAsking } from '@/canvas/prefixQuestion'
import { useImagePicker } from '@/canvas/ImagePicker'
import { CardSources } from '@/canvas/Toolbar'
import { useT } from '@/lib/i18n'
import { MODULES } from '@/modules/registry'

export type MenuTarget = { kind: 'pane'; point: XYPosition } | { kind: 'selection' }
export type PlaceTool = 'frame' | 'sticky' | 'text' | 'code' | 'timer'

type Props = {
  target: MenuTarget | null
  onPlace: (tool: PlaceTool, point: XYPosition) => void
  onAddCards: (tasks: Task[], point: XYPosition) => void
  onAddModule: (kind: string, point: XYPosition) => void
  onAddImages: (files: File[], point: XYPosition) => void
  /** Absent when everything selected is locked. */
  onDelete?: () => void
  /** Set when the selection is one element a link can point at. */
  onCopyLink?: () => void
  /** Set when the selection can be locked, or is locked whole and can be unlocked. */
  lock?: { locked: boolean; toggle: () => void }
  /** How many selected cards are expanded and collapsed, for the collapse items. */
  cards: { expanded: number; collapsed: number }
  onCollapse: (collapsed: boolean) => void
  /** Set when the selection is one element a timer can attach to. */
  onAddTimer?: () => void
  children: ReactNode
}

const PLACE: { tool: PlaceTool; label: [string, string]; Icon: typeof Frame }[] = [
  { tool: 'frame', label: ['Add frame', '添加框架'], Icon: Frame },
  { tool: 'sticky', label: ['Add sticky note', '添加便签'], Icon: StickyNote },
  { tool: 'text', label: ['Add text', '添加文本'], Icon: Type },
  { tool: 'code', label: ['Add code', '添加代码'], Icon: Code },
  { tool: 'timer', label: ['Add reminder', '添加提醒'], Icon: AlarmClock },
]

const CANVAS_TARGETS =
  '.react-flow__pane, .react-flow__node, .react-flow__edge, .edge-label-place, .react-flow__nodesselection-rect'

/** Right-click menu: add elements at the clicked spot, or act on the selection. */
export function CanvasContextMenu({
  target,
  onPlace,
  onAddCards,
  onAddModule,
  onAddImages,
  onDelete,
  onCopyLink,
  lock,
  cards,
  onCollapse,
  onAddTimer,
  children,
}: Props) {
  const t = useT()
  // Screen point where "Add task card" opens its input; the card lands there too.
  const [cardAt, setCardAt] = useState<XYPosition | null>(null)
  // The menu traps focus while open, so the chosen action runs once it has closed;
  // otherwise a new note or the card input could not take focus.
  const pending = useRef<(() => void) | null>(null)
  const later = (action: () => void) => () => {
    pending.current = action
  }
  // Pictures land where the menu was opened.
  const imagesAt = useRef<XYPosition | null>(null)
  const images = useImagePicker((files) => {
    if (imagesAt.current) onAddImages(files, imagesAt.current)
  })

  return (
    <>
      {images.input}
      <ContextMenu>
        <ContextMenuTrigger
          asChild
          onContextMenu={(event) => {
            // Zoom controls and node toolbars set no target; a stale one would act on the old spot.
            if (!(event.target as Element).closest(CANVAS_TARGETS)) event.preventDefault()
          }}
        >
          {children}
        </ContextMenuTrigger>
        <ContextMenuContent
          className="w-48"
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            pending.current?.()
            pending.current = null
          }}
        >
          {target?.kind === 'pane' && (
            <>
              <ContextMenuItem onSelect={later(() => setCardAt(target.point))}>
                <TicketPlus strokeWidth={1.75} />
                {t('Add task card', '添加任务卡片')}
              </ContextMenuItem>
              {PLACE.map(({ tool, label, Icon }) => (
                <ContextMenuItem key={tool} onSelect={later(() => onPlace(tool, target.point))}>
                  <Icon strokeWidth={1.75} />
                  {t(...label)}
                </ContextMenuItem>
              ))}
              <ContextMenuItem
                onSelect={() => {
                  // Opened in the click itself: a picker needs the person's gesture.
                  imagesAt.current = target.point
                  images.open()
                }}
              >
                <ImagePlus strokeWidth={1.75} />
                {t('Add image', '添加图片')}
              </ContextMenuItem>
              {MODULES.map(({ kind, name, Icon }) => (
                <ContextMenuItem key={kind} onSelect={later(() => onAddModule(kind, target.point))}>
                  <Icon strokeWidth={1.75} />
                  {t('Add {n}', '添加{n}').replace('{n}', name)}
                </ContextMenuItem>
              ))}
            </>
          )}
          {target?.kind === 'selection' && (
            <>
              {cards.expanded > 0 && (
                <ContextMenuItem onSelect={() => onCollapse(true)}>
                  <Minimize2 strokeWidth={1.75} />
                  {t(cards.expanded > 1 ? 'Collapse cards' : 'Collapse card', '收起卡片')}
                </ContextMenuItem>
              )}
              {cards.collapsed > 0 && (
                <ContextMenuItem onSelect={() => onCollapse(false)}>
                  <Maximize2 strokeWidth={1.75} />
                  {t(cards.collapsed > 1 ? 'Expand cards' : 'Expand card', '展开卡片')}
                </ContextMenuItem>
              )}
              {onAddTimer && (
                <ContextMenuItem onSelect={later(onAddTimer)}>
                  <AlarmClock strokeWidth={1.75} />
                  {t('Add reminder', '添加提醒')}
                </ContextMenuItem>
              )}
              {onCopyLink && (
                <ContextMenuItem onSelect={onCopyLink}>
                  <Link strokeWidth={1.75} />
                  {t('Copy link', '复制链接')}
                </ContextMenuItem>
              )}
              {lock && (
                <ContextMenuItem onSelect={lock.toggle}>
                  {lock.locked ? <LockOpen strokeWidth={1.75} /> : <Lock strokeWidth={1.75} />}
                  {lock.locked ? t('Unlock', '解锁') : t('Lock', '锁定')}
                </ContextMenuItem>
              )}
              {onDelete && (
                <ContextMenuItem variant="destructive" onSelect={later(onDelete)}>
                  <Trash2 strokeWidth={1.75} />
                  {t('Delete', '删除')}
                </ContextMenuItem>
              )}
            </>
          )}
        </ContextMenuContent>
      </ContextMenu>
      <Popover open={cardAt !== null} onOpenChange={(open) => !open && setCardAt(null)}>
        <PopoverAnchor
          className="fixed size-0"
          style={{ left: cardAt?.x ?? 0, top: cardAt?.y ?? 0 }}
        />
        <PopoverContent
          align="start"
          className="w-96 p-2"
          onEscapeKeyDown={keepOpenWhileSuggesting}
          onInteractOutside={keepOpenWhileAsking}
        >
          <CardSources
            onAdd={(tasks) => cardAt && onAddCards(tasks, cardAt)}
            onDone={() => setCardAt(null)}
          />
        </PopoverContent>
      </Popover>
    </>
  )
}
