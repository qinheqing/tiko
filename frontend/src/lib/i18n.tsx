import { useSyncExternalStore } from 'react'

export type Lang = 'en' | 'zh'

export const LANGS: { value: Lang; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'zh', label: '简体中文' },
]

// Same key as the inline script in index.html, which sets <html lang> before first paint.
const KEY = 'tiko.lang'
const listeners = new Set<() => void>()

function isLang(value: string | null): value is Lang {
  return value === 'en' || value === 'zh'
}

function read(): Lang {
  try {
    const stored = localStorage.getItem(KEY)
    return isLang(stored) ? stored : 'en'
  } catch {
    // Storage can throw when site data is blocked; the language then lives only for this page.
    return fallback
  }
}

let fallback: Lang = 'en'
let current: Lang = typeof window === 'undefined' ? 'en' : read()

function apply() {
  if (typeof document !== 'undefined') document.documentElement.lang = current
  listeners.forEach((listener) => listener())
}

/** Switches the interface language, in this browser. */
export function setLang(lang: Lang) {
  if (lang === current) return
  fallback = lang
  current = lang
  try {
    localStorage.setItem(KEY, lang)
  } catch {
    // Keep the in-memory choice.
  }
  apply()
}

export function initLang() {
  apply()
}

export function getLang(): Lang {
  return current
}

const translate = (lang: Lang) => (en: string, zh: string) => (lang === 'zh' ? zh : en)

/** Text in the current interface language: the English source and its Simplified Chinese. */
export const t: (en: string, zh: string) => string = (en, zh) => translate(current)(en, zh)

export function useLang(): Lang {
  return useSyncExternalStore(subscribe, getLang, () => 'en' as const)
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** `t` that re-renders the component when the language changes; a new function per language. */
export function useT() {
  const lang = useSyncExternalStore(subscribe, getLang, () => 'en' as const)
  return translate(lang)
}
