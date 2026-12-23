import { beforeEach, expect, test } from 'vitest'
import { boardHref, clearElement, goTo, leavePublicLink } from '@/lib/navigation'

const address = () => window.location.pathname + window.location.search

beforeEach(() => window.history.replaceState(null, '', '/'))

test('a link names the board, and the element when it has one', () => {
  expect(boardHref('b 1')).toBe('/?board=b%201')
  expect(boardHref('b1', 'n&2')).toBe('/?board=b1&element=n%262')
})

test('the element leaves the address once used, and with a move to another board', () => {
  window.history.replaceState(null, '', '/?board=b1&element=n1')
  clearElement()
  expect(address()).toBe('/?board=b1')
  window.history.replaceState(null, '', '/?board=b1&element=n1')
  goTo('b2')
  expect(address()).toBe('/?board=b2')
})

test('a public link that turns into the board keeps its element', () => {
  window.history.replaceState(null, '', '/p/token?element=n1')
  leavePublicLink('b1')
  expect(address()).toBe('/?board=b1&element=n1')
})
