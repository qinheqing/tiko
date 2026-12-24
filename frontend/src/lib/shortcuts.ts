import { useLayoutEffect, useRef } from 'react'
import { useHotkeys, type HotkeyCallback, type Options } from 'react-hotkeys-hook'
import { t } from '@/lib/i18n'
type Shortcut = {
  /** react-hotkeys-hook syntax; a comma separates alternatives, `mod` is Cmd on macOS and Ctrl elsewhere. */
  keys: string
  label: string
  group: 'General' | 'Tools' | 'Edit' | 'Canvas'
  /** Shown instead of the keys when they read badly, like shift+slash for "?". */
  display?: string
}

/** Every keyboard shortcut in one place: the help dialog lists them and tooltips show them. */
const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent)

/** `label` and `display` follow the interface language, so they are read when shown. */
function shortcut(
  keys: string,
  en: string,
  zh: string,
  group: Shortcut['group'],
  displayEn?: string | (() => string),
  displayZh?: string,
): Shortcut {
  return {
    keys,
    group,
    get label() {
      return t(en, zh)
    },
    ...(displayEn && {
      get display() {
        return t(typeof displayEn === 'function' ? displayEn() : displayEn, displayZh ?? '')
      },
    }),
  }
}

export const SHORTCUTS = {
  help: shortcut('shift+slash', 'Keyboard shortcuts', '键盘快捷方式', 'General', '?', '?'),
  search: shortcut('mod+k, mod+f', 'Search the board', '搜索画板', 'General'),
  commands: shortcut('mod+p, mod+shift+p', 'Commands', '命令', 'General'),
  settings: shortcut('mod+comma', 'Settings', '设置', 'General'),
  // On Home, where no board takes the search keys.
  findBoard: shortcut(
    'slash, mod+k',
    'Find a board on Home',
    '在首页查找画板',
    'General',
    '/',
    '/',
  ),
  // Handled by the search palette; listed so the help dialog and the palette show it.
  selectMatches: shortcut('mod+enter', 'Select all search results', '选中全部搜索结果', 'General'),
  select: shortcut('v', 'Select', '选择工具', 'Tools'),
  hand: shortcut('h', 'Hand', '抓手', 'Tools'),
  frame: shortcut('f', 'Frame', '框架', 'Tools'),
  sticky: shortcut('n', 'Sticky note', '便签', 'Tools'),
  text: shortcut('t', 'Text', '文本', 'Tools'),
  code: shortcut('k', 'Code', '代码', 'Tools'),
  shape: shortcut('s', 'Shapes', '形状', 'Tools'),
  timer: shortcut('r', 'Reminder', '提醒', 'Tools'),
  image: shortcut('i', 'Image', '图片', 'Tools'),
  sticker: shortcut('e', 'Stickers', '贴纸', 'Tools'),
  card: shortcut('c', 'Task card', '任务卡片', 'Tools'),
  module: shortcut('m', 'Modules', '模块', 'Tools'),
  cancel: shortcut('escape', 'Back to Select', '回到选择工具', 'Tools'),
  undo: shortcut('mod+z', 'Undo', '撤销', 'Edit'),
  redo: shortcut('mod+shift+z, ctrl+y', 'Redo', '重做', 'Edit'),
  copy: shortcut('mod+c', 'Copy', '复制', 'Edit'),
  cut: shortcut('mod+x', 'Cut', '剪切', 'Edit'),
  paste: shortcut('mod+v', 'Paste at the cursor', '粘贴到光标处', 'Edit'),
  pasteCode: shortcut('mod+shift+v', 'Paste as code', '粘贴为代码', 'Edit'),
  duplicate: shortcut('mod+d', 'Duplicate', '创建副本', 'Edit'),
  lock: shortcut('mod+shift+l', 'Lock or unlock', '锁定或解锁', 'Edit'),
  selectAll: shortcut('mod+a', 'Select all', '全选', 'Edit'),
  labelArrow: shortcut('enter', 'Label the selected arrow', '为所选箭头添加标签', 'Edit'),
  // Handled by the canvas library; listed so the help dialog is complete.
  remove: shortcut('delete, backspace', 'Delete selection', '删除所选内容', 'Edit'),
  addToSelection: shortcut(
    'shift',
    'Add to selection',
    '加选',
    'Edit',
    'Shift + click',
    'Shift + 点击',
  ),
  back: shortcut('b', 'Back to where you were', '回到之前的位置', 'Canvas'),
  pan: shortcut('space', 'Pan', '平移', 'Canvas', 'Space + drag', '空格 + 拖动'),
  copyDrag: shortcut('alt', 'Drag a copy', '拖出副本', 'Edit', 'Alt + drag', 'Alt + 拖动'),
  freeDrag: shortcut(
    'mod',
    'Move without snapping',
    '移动时不吸附',
    'Canvas',
    () => `${isMac ? '⌘' : 'Ctrl'} + drag`,
    `${isMac ? '⌘' : 'Ctrl'} + 拖动`,
  ),
} satisfies Record<string, Shortcut>

export type ShortcutId = keyof typeof SHORTCUTS

const KEY_NAMES: Record<string, string> = {
  mod: isMac ? '⌘' : 'Ctrl',
  ctrl: isMac ? '⌃' : 'Ctrl',
  shift: 'Shift',
  alt: isMac ? '⌥' : 'Alt',
  escape: 'Esc',
  comma: ',',
  enter: '↵',
  delete: 'Delete',
  backspace: 'Backspace',
  space: 'Space',
}

/** Human-readable alternatives, each a list of keys: "mod+d" → [["⌘", "D"]]. */
export function formatShortcut(id: ShortcutId): string[][] {
  const shortcut: Shortcut = SHORTCUTS[id]
  if (shortcut.display) return [[shortcut.display]]
  return shortcut.keys.split(',').map((combo) =>
    combo
      .trim()
      .split('+')
      .map((key) => KEY_NAMES[key] ?? key.toUpperCase()),
  )
}

/** Tooltip text like "Frame (F)". */
export function withShortcut(id: ShortcutId) {
  return `${SHORTCUTS[id].label} (${formatShortcut(id)[0].join('+')})`
}

// Board shortcuts must not act on the canvas hidden behind Settings or another dialog.
const dialogOpen = () =>
  document.querySelector('[data-slot="dialog-content"], [data-slot="sheet-content"]') !== null

/** For undo and redo: an expanded module edits the board, so its view lets them through. */
export const dialogOverBoard = () =>
  document.querySelector(
    '[data-slot="dialog-content"]:not([data-module-expanded]), [data-slot="sheet-content"]',
  ) !== null

/** Binds a shortcut from the registry; ignored while typing in inputs or with a dialog open. */
export function useShortcut(id: ShortcutId, handler: HotkeyCallback, options?: Options) {
  // The library memoizes the callback; a ref keeps the latest one without dependency lists.
  const latest = useRef(handler)
  useLayoutEffect(() => {
    latest.current = handler
  })
  return useHotkeys(SHORTCUTS[id].keys, (...args) => latest.current(...args), {
    preventDefault: true,
    ignoreEventWhen: dialogOpen,
    ...options,
  })
}
