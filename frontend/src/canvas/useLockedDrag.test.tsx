import { fireEvent, render, screen } from '@testing-library/react'
import { beforeAll, expect, test, vi } from 'vitest'
import { useLockedDrag } from '@/canvas/useLockedDrag'

beforeAll(() => {
  // jsdom has no PointerEvent; a mouse event with the pointer's fields stands in for it.
  window.PointerEvent ??= class extends MouseEvent {
    pointerId: number
    pointerType: string
    isPrimary: boolean
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init)
      this.pointerId = init.pointerId ?? 0
      this.pointerType = init.pointerType ?? ''
      this.isPrimary = init.isPrimary ?? false
    }
  } as unknown as typeof PointerEvent
})

function setup() {
  const onPane = vi.fn()
  function Board() {
    const drag = useLockedDrag(true)
    return (
      <div {...drag}>
        <div
          className="react-flow__pane"
          onPointerDown={(e) => e.target === e.currentTarget && onPane(e.clientX, e.clientY)}
        >
          <div className="react-flow__node locked">
            <p>note</p>
            <a href="#x">link</a>
          </div>
          <div className="react-flow__node">free</div>
        </div>
      </div>
    )
  }
  render(<Board />)
  return onPane
}

const drag = (from: Element, to: number, extra: object = {}) => {
  const base = { pointerId: 1, isPrimary: true, pointerType: 'mouse', button: 0, buttons: 1 }
  fireEvent.pointerDown(from, { ...base, clientX: 10, clientY: 10, ...extra })
  fireEvent.pointerMove(from, { ...base, clientX: to, clientY: 10, ...extra })
}

test('a drag from a locked element starts the box where the press was', () => {
  const onPane = setup()
  drag(screen.getByText('note'), 40)
  expect(onPane).toHaveBeenCalledExactlyOnceWith(10, 10)
})

test('a click, a link, a free element, Shift and a finger start none', () => {
  const onPane = setup()
  drag(screen.getByText('note'), 11)
  drag(screen.getByText('link'), 40)
  drag(screen.getByText('free'), 40)
  drag(screen.getByText('note'), 40, { shiftKey: true })
  drag(screen.getByText('note'), 40, { pointerType: 'touch' })
  expect(onPane).not.toHaveBeenCalled()
})
