import { createContext, useContext } from 'react'

/** True on a board the person can only view: elements hide their editing controls. */
export const ReadOnlyContext = createContext(false)

/** True inside an element locked in place: its own editing controls hide, arrows still attach. */
export const LockedContext = createContext(false)

/** Whether the element here can be edited: neither on a board to view nor in a locked element. */
export const useReadOnly = () => {
  const board = useContext(ReadOnlyContext)
  const locked = useContext(LockedContext)
  return board || locked
}

/** True when the board is zoomed so far out that elements are drawn as blocks. */
export const FarContext = createContext(false)
