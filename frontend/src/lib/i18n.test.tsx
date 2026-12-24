import { afterEach, beforeEach, expect, test } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { getLang, setLang, t, useT } from './i18n'

function Text() {
  const t = useT()
  return <p>{t('Board', '画板')}</p>
}

beforeEach(() => setLang('en'))

afterEach(() => {
  localStorage.clear()
  setLang('en')
})

test('the interface is English until the user picks Chinese', () => {
  expect(getLang()).toBe('en')
  expect(t('Board', '画板')).toBe('Board')
  setLang('zh')
  expect(t('Board', '画板')).toBe('画板')
})

test('a component shows the text of the current language and follows a change', () => {
  render(<Text />)
  expect(screen.getByText('Board')).toBeInTheDocument()
  act(() => setLang('zh'))
  expect(screen.getByText('画板')).toBeInTheDocument()
  act(() => setLang('en'))
  expect(screen.getByText('Board')).toBeInTheDocument()
})

test('the choice is kept in this browser', () => {
  setLang('zh')
  expect(localStorage.getItem('tiko.lang')).toBe('zh')
})
