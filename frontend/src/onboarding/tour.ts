import { driver, type DriveStep, type Driver } from 'driver.js'
import 'driver.js/dist/driver.css'
import '@/onboarding/tour.css'
import { formatShortcut, type ShortcutId } from '@/lib/shortcuts'
import { t } from '@/lib/i18n'
import { loops } from '@/onboarding/loops'

export type StepId = 'welcome' | 'add' | 'search' | 'timer' | 'gantt' | 'focus' | 'arrange'

type Step = {
  id: StepId
  // A `data-tour` value; without one, or when it is not on screen, the step is centered.
  anchor?: string
  title: string
  text: string
}

const key = (id: ShortcutId) => `<kbd>${formatShortcut(id)[0].join('')}</kbd>`

type Say = [en: string, zh: string]

// The words are read when a step is shown, in the language of that moment.
function step({
  title,
  text,
  ...rest
}: Omit<Step, 'title' | 'text'> & { title: Say; text: Say }): Step {
  return {
    ...rest,
    get title() {
      return t(...title)
    },
    get text() {
      return t(...text)
    },
  }
}

export const STEPS: Step[] = [
  step({
    id: 'welcome',
    title: ['Welcome to tiko', '欢迎使用 tiko'],
    text: [
      'Cards on this board are live: their status comes from your tracker and refreshes by itself. A quick look around.',
      '画板上的卡片是实时的：状态来自你的跟踪器并自动刷新。快速看一下。',
    ],
  }),
  step({
    id: 'add',
    anchor: 'tool-card',
    title: ['Add tasks', '添加任务'],
    text: [
      `Type a key like DEMO-12 or a JQL query, or paste a task link anywhere on the board. ${key('card')}`,
      `输入任务键（如 DEMO-12）或 JQL 查询，或在画板任意位置粘贴任务链接。${key('card')}`,
    ],
  }),
  step({
    id: 'search',
    title: ['Find anything', '查找任何内容'],
    text: [
      `${key('search')} searches cards, notes and reminders. Narrow it with <code>status:</code>, <code>@name</code>, <code>type:</code>, <code>priority:</code> or <code>#frame</code>. ${key('commands')} runs commands.`,
      `${key('search')} 可搜索卡片、便签和提醒。可用 <code>status:</code>、<code>@name</code>、<code>type:</code>、<code>priority:</code> 或 <code>#frame</code> 缩小范围。${key('commands')} 可运行命令。`,
    ],
  }),
  step({
    id: 'timer',
    anchor: 'tool-timer',
    title: ['Set a reminder', '设置提醒'],
    text: [
      `A reminder by a card goes off later or on a status change. Find them all top right or in the main menu. ${key('timer')}`,
      `卡片旁的提醒会在到点或状态变更时响铃。可在右上角或主菜单中查看全部提醒。${key('timer')}`,
    ],
  }),
  step({
    id: 'gantt',
    anchor: 'tool-module',
    title: ['Plan on a Gantt', '在甘特图上规划'],
    text: [
      `Add a Gantt chart from Modules and drag cards onto it. Bars keep the live status. ${key('module')}`,
      `从“模块”中添加甘特图，并把卡片拖到图上。条形会保持实时状态。${key('module')}`,
    ],
  }),
  step({
    id: 'focus',
    anchor: 'focus',
    title: ['Focus with music', '伴着音乐专注'],
    text: [
      'A pomodoro timer with music. Start a session, skip a track or add your own.',
      '带音乐的番茄计时器。开始一次专注，跳过一首曲目或添加你自己的音乐。',
    ],
  }),
  step({
    id: 'arrange',
    anchor: 'about',
    title: ['Arrange it your way', '按你的方式排布'],
    text: [
      `Group cards with frames, notes and arrows. ${key('help')} shows every shortcut. Run this tour again from About.`,
      `用框架、便签和箭头为卡片分组。${key('help')} 可查看所有快捷键。可在“关于”中再次运行导览。`,
    ],
  }),
]

export function driveSteps(): DriveStep[] {
  return STEPS.map((step) => ({
    element: step.anchor
      ? (document.querySelector<HTMLElement>(`[data-tour="${step.anchor}"]`) ?? undefined)
      : undefined,
    popover: {
      title: step.title,
      description: `<div class="tour-loop" aria-hidden="true">${loops()[step.id]}</div><p>${step.text}</p>`,
    },
  }))
}

let current: Driver | undefined

// Board shortcuts and paste act behind the overlay and pull the board out from under the tour.
// The tour reads its own keys on keyup and traps Tab on keydown, so only Tab goes through.
// Listening for good rather than per run keeps the guard from outliving a tour it missed.
function blockBoardInput(event: Event) {
  if (!current?.isActive()) return
  if (event instanceof KeyboardEvent && event.key === 'Tab') return
  event.stopPropagation()
}
window.addEventListener('keydown', blockBoardInput, true)
window.addEventListener('paste', blockBoardInput, true)

/** Runs the tour; `onEnd` runs however it ends. */
export function runTour(onEnd?: () => void) {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const tour = driver({
    steps: driveSteps(),
    animate: !reducedMotion,
    smoothScroll: false,
    allowClose: true,
    // A click on the highlighted button or a stray one on the dimmed board must not end the tour.
    disableActiveInteraction: true,
    overlayClickBehavior: () => {},
    overlayOpacity: 0.45,
    stagePadding: 6,
    stageRadius: 10,
    popoverClass: 'tour-popover',
    popoverOffset: 12,
    showProgress: true,
    progressText: t('{{current}} of {{total}}', '{{current}} / {{total}}'),
    nextBtnText: t('Next', '下一步'),
    prevBtnText: t('Back', '上一步'),
    doneBtnText: t('Done', '完成'),
    // driver.js focuses the first button, the close cross, and the browser rings it on open.
    // Focus the dialog itself instead: keys still work and Tab still enters the buttons.
    onPopoverRender: ({ wrapper }) => {
      wrapper.tabIndex = -1
      queueMicrotask(() => wrapper.focus({ preventScroll: true }))
    },
    // Every way a person ends it passes here; the later onDestroyed is skipped for a tour
    // closed before its first frame.
    onDestroyStarted: () => {
      tour.destroy()
      onEnd?.()
    },
  })
  current = tour
  tour.drive()
  return tour
}
