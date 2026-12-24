import { getLang, t } from '@/lib/i18n'

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['week', 7 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
]

// One set per language, made on first use; English formats each number the way it always did.
const FORMATS: Record<string, ReturnType<typeof make>> = {}

function make(locale: string) {
  return {
    relative: new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }),
    monthDay: new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }),
    monthDayYear: new Intl.DateTimeFormat(locale, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }),
  }
}

function formats() {
  const locale = getLang() === 'zh' ? 'zh-CN' : 'en'
  return (FORMATS[locale] ??= make(locale))
}

/** "3 days ago", "yesterday", "just now"; null when the date is missing or unparsable. */
export function relativeTime(iso: string | null, now = Date.now()): string | null {
  const time = iso ? Date.parse(iso) : NaN
  if (Number.isNaN(time)) return null
  const seconds = (time - now) / 1000
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size)
      return formats().relative.format(Math.round(seconds / size), unit)
  }
  return t('just now', '刚刚')
}

const DAY_MS = 24 * 3600 * 1000

/** "30 days left" until the board goes for good; its last 24 hours read "Goes today". */
export function timeLeft(purgeAt: string, now = Date.now()): string {
  // Counted in started days, so a board just deleted shows the 30 days its confirm promised.
  const days = Math.ceil((Date.parse(purgeAt) - now) / DAY_MS)
  return days <= 1
    ? t('Goes today', '今天彻底删除')
    : t('{n} days left', '{n} 天后彻底删除').replace('{n}', String(days))
}

/** The day in words: "Nov 16", with the year ("Nov 16, 2026") outside the current one. */
export function shortDate(at: number, now = Date.now()): string {
  const sameYear = new Date(at).getFullYear() === new Date(now).getFullYear()
  return (sameYear ? formats().monthDay : formats().monthDayYear).format(at)
}
