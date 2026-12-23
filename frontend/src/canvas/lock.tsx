import { useContext, type ComponentType } from 'react'
import type { NodeProps } from '@xyflow/react'
import { LockedContext } from '@/canvas/readonly'
import type { AppNode, Lockable } from '@/canvas/types'

/** The id of the person who locked the element in place, if anyone did. */
export const lockOf = (node: { data: unknown }) => (node.data as Lockable).lock

/** Whether the element can be locked: not an arrow's end, a reminder or a picture on its way. */
export const lockable = (node: AppNode) =>
  node.type !== 'anchor' &&
  node.type !== 'timer' &&
  !(node.type === 'image' && !node.data.file && !node.data.sticker)

/** The selected elements locked by the person, or unlocked; one call is one undo step. */
export function withLock(nodes: AppNode[], person: string | null): AppNode[] {
  return nodes.map((node) => {
    if (!node.selected || !lockable(node) || Boolean(lockOf(node)) === (person !== null))
      return node
    const { lock: _old, ...data } = node.data as Lockable
    return { ...node, data: person === null ? data : { ...data, lock: person } } as AppNode
  })
}

/** Locked elements and the frames that hold them: none of these can be deleted. */
export function undeletable(nodes: AppNode[]): Set<string> {
  const ids = new Set<string>()
  for (const node of nodes) {
    if (!lockOf(node)) continue
    ids.add(node.id)
    if (node.parentId) ids.add(node.parentId)
  }
  return ids
}

// A drawn node keeps its identity between renders, so locked ones are not redrawn on every drag.
const drawn = new WeakMap<AppNode, AppNode>()

const MARK = 'locked'
const marks = (node: AppNode) => node.className?.split(' ') ?? []

/**
 * A node as the canvas gets it: a locked one takes no drag, and neither it nor a frame that
 * `keeps` one is deleted. xyflow hands drawn nodes back on a
 * drop or an edit, so marks from an earlier lock are taken off here too.
 */
export function asLocked(node: AppNode, keeps = false): AppNode {
  const locked = Boolean(lockOf(node))
  const stays = locked || keeps
  if (!stays && node.deletable !== false && !marks(node).includes(MARK)) return node
  let next = drawn.get(node)
  if (!next || (next.deletable === false) !== stays) {
    const { draggable: _drag, deletable: _delete, ...rest } = node
    const others = marks(node).filter((name) => name !== MARK)
    const className = (locked ? [...others, MARK] : others).join(' ') || undefined
    next = {
      ...rest,
      className,
      ...(locked && { draggable: false }),
      ...(stays && { deletable: false }),
    } as AppNode
    drawn.set(node, next)
  }
  return next
}

/** Hides an element's own editing controls while it is locked. */
export function withLockedView<P extends NodeProps>(View: ComponentType<P>) {
  function LockedView(props: P) {
    const outer = useContext(LockedContext)
    return (
      <LockedContext.Provider value={outer || Boolean(lockOf(props))}>
        <View {...props} />
      </LockedContext.Provider>
    )
  }
  LockedView.displayName = `LockedView(${View.displayName ?? View.name})`
  return LockedView
}

/** The nodes with locked frames deselected around a selected child, so a drag of it moves it. */
export function withoutLockedParents(nodes: AppNode[], id: string): AppNode[] {
  const child = nodes.find((n) => n.id === id)
  if (!child?.selected || !child.parentId || lockOf(child)) return nodes
  // xyflow leaves the child to its selected frame, and a locked frame goes nowhere.
  const kept = nodes.some((n) => n.id === child.parentId && n.selected && lockOf(n))
  if (!kept) return nodes
  return nodes.map((n) => (n.id === child.parentId ? { ...n, selected: false } : n))
}
