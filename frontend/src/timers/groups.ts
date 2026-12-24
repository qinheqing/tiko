import { t } from '@/lib/i18n'
import type { TimerEntry } from './useTimers'

export type Group = { title: string; timers: TimerEntry[] }

export const sameDay = (a: number, b: number) =>
  new Date(a).toDateString() === new Date(b).toDateString()

/** Gone off, today, later, waiting for a status, done; empty groups are left out. */
export function groupTimers(timers: TimerEntry[], now: number): Group[] {
  const running = timers.filter((t) => t.state === 'running' || t.state === 'soon')
  return [
    { title: t('Gone off', '已响铃'), timers: timers.filter((t) => t.state === 'fired') },
    { title: t('Today', '今天'), timers: running.filter((t) => sameDay(t.at!, now)) },
    { title: t('Later', '以后'), timers: running.filter((t) => !sameDay(t.at!, now)) },
    {
      title: t('Waiting for status', '等待状态变更'),
      timers: timers.filter((t) => t.state === 'watching'),
    },
    { title: t('Done', '已完成'), timers: timers.filter((t) => t.state === 'done') },
  ].filter((g) => g.timers.length > 0)
}
