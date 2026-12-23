import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { followBoardLink, isHere, parseBoardLink, shortAddress, textParts } from '@/lib/board-links'

const here = window.location.origin
const search = () => window.location.search

beforeEach(() => window.history.replaceState(null, '', '/?board=b1'))
afterEach(() => vi.restoreAllMocks())

test('only an address of this tiko that names a board is a board link', () => {
  expect(parseBoardLink(` ${here}/?board=b1&element=n1 `)).toMatchObject({
    board: 'b1',
    element: 'n1',
  })
  expect(parseBoardLink(`${here}/p/tok?element=n1`)).toMatchObject({ token: 'tok', element: 'n1' })
  for (const other of [
    `${here}/`,
    'https://example.com/?board=b1',
    'deploy',
    'javascript:alert(1)',
  ])
    expect(parseBoardLink(other)).toBeNull()
})

test('a link to the open board moves there, one to another board opens it', () => {
  const link = parseBoardLink(`${here}/?board=b1&element=n1`)!
  expect(isHere(link)).toBe(true)
  followBoardLink(link)
  expect(search()).toBe('?board=b1&element=n1')
  followBoardLink(parseBoardLink(`${here}/?board=b2&element=n2`)!)
  expect(search()).toBe('?board=b2&element=n2')
  followBoardLink(parseBoardLink(`${here}/?board=b3`)!)
  expect(search()).toBe('?board=b3')
})

test('text is cut into words and addresses, without the punctuation after them', () => {
  expect(textParts('See https://a.dev/x, then (https://b.dev/y_(z)).')).toEqual([
    { text: 'See ' },
    { text: 'https://a.dev/x', href: 'https://a.dev/x' },
    { text: ', then (' },
    { text: 'https://b.dev/y_(z)', href: 'https://b.dev/y_(z)' },
    { text: ').' },
  ])
  expect(textParts('no links: javascript:alert(1) ftp://a')).toEqual([
    { text: 'no links: javascript:alert(1) ftp://a' },
  ])
  expect(textParts('http:// alone')).toEqual([{ text: 'http:// alone' }])
})

test('an address is shown short', () => {
  expect(shortAddress('https://www.tiko.run/')).toBe('tiko.run')
  expect(shortAddress('https://docs.tiko.run/api')).toBe('docs.tiko.run/api')
  expect(shortAddress('https://docs.tiko.run/guides/en/working-together/live')).toBe(
    'docs.tiko.run/…/live',
  )
  expect(shortAddress('https://example.com/?q=' + 'x'.repeat(80))).toBe('example.com/…')
  expect(shortAddress(`https://${'long.'.repeat(12)}dev/${'p'.repeat(90)}`).length).toBeLessThan(33)
  expect(shortAddress(`${here}/?board=b1&element=n1`)).toBe('Link to an element')
  expect(shortAddress(`${here}/?board=b1`)).toBe('Link to a board')
})
