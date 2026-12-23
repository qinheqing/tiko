import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { LinkedText } from '@/canvas/nodes/LinkedText'

beforeEach(() => window.history.replaceState(null, '', '/?board=b1'))

test('an address in a note is a short link that opens in a new tab', () => {
  const onClick = vi.fn()
  const { container } = render(
    <div onClick={onClick}>
      <LinkedText text="Docs: https://docs.tiko.run/api." />
    </div>,
  )
  expect(container.textContent).toBe('Docs: docs.tiko.run/api.')
  const link = screen.getByRole('link')
  expect(link).toMatchObject({ href: 'https://docs.tiko.run/api', target: '_blank' })
  expect(link.getAttribute('rel')).toContain('noopener')
  expect(link.title).toBe('https://docs.tiko.run/api')
  // Opening it does not select the element under it.
  expect(fireEvent.click(link)).toBe(true)
  expect(onClick).not.toHaveBeenCalled()
})

test('a press that drags the element, or a Shift click, opens nothing', () => {
  render(<LinkedText text="https://a.dev" />)
  const link = screen.getByRole('link')
  fireEvent.pointerDown(link, { clientX: 10, clientY: 10 })
  expect(fireEvent.click(link, { clientX: 60, clientY: 10 })).toBe(false)
  expect(fireEvent.click(link, { clientX: 10, clientY: 10, shiftKey: true })).toBe(false)
})

test('a link to an element of this board moves the board in place', () => {
  render(<LinkedText text={`${window.location.origin}/?board=b1&element=n1`} />)
  expect(fireEvent.click(screen.getByText('Link to an element'))).toBe(false)
  expect(window.location.search).toBe('?board=b1&element=n1')
})
