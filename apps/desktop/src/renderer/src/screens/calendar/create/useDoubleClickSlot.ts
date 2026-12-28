import { type MouseEvent, useEffect, useRef } from 'react'

/* The page cannot read the system's double-click interval; this outlasts the usual defaults
 * (500 ms on macOS and Windows) and still drops a press left over from an earlier click. */
const DOUBLE_CLICK_MS = 1000

export interface DoubleClickSlot<Slot> {
  /** Called from the empty slot's click; a press on an object over it never reaches it. */
  press: (click: MouseEvent, slot: Slot) => void
}

/**
 * Creates at the slot of a double-click's first press. That press selects the day, which opens
 * the panel beside the grid and narrows it, so the second press can land on the next column,
 * another minute, an object, or the panel itself, outside the grid. Listening on the document
 * while the grid is mounted catches it wherever it lands; caught on the way down, that press
 * neither moves focus, selects, nor reaches the target. A double-click whose first press was
 * on an object is let through. With an `onCreate` that does nothing, the rest of the
 * double-click is only dropped.
 */
export function useDoubleClickSlot<Slot>(onCreate: (slot: Slot) => void): DoubleClickSlot<Slot> {
  const first = useRef<{ slot: Slot; at: number } | null>(null)
  const create = useRef(onCreate)
  create.current = onCreate

  useEffect(() => {
    const continues = (event: globalThis.MouseEvent): boolean =>
      event.detail >= 2 && first.current !== null && event.timeStamp - first.current.at <= DOUBLE_CLICK_MS
    const onMouseDown = (press: globalThis.MouseEvent) => {
      if (continues(press)) press.preventDefault()
    }
    const onClick = (click: globalThis.MouseEvent) => {
      if (click.detail <= 1) first.current = null
      else if (continues(click)) click.stopPropagation()
    }
    const onDoubleClick = (doubleClick: globalThis.MouseEvent) => {
      const pressed = continues(doubleClick) ? first.current : null
      first.current = null
      if (!pressed) return
      doubleClick.stopPropagation()
      create.current(pressed.slot)
    }
    document.addEventListener('mousedown', onMouseDown, true)
    document.addEventListener('click', onClick, true)
    document.addEventListener('dblclick', onDoubleClick, true)
    return () => {
      document.removeEventListener('mousedown', onMouseDown, true)
      document.removeEventListener('click', onClick, true)
      document.removeEventListener('dblclick', onDoubleClick, true)
    }
  }, [])

  return {
    press: (click, slot) => {
      if (click.detail <= 1) first.current = { slot, at: click.timeStamp }
    },
  }
}
