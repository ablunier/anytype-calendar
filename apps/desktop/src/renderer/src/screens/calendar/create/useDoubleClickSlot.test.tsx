import { renderHook } from '@testing-library/react'
import type { MouseEvent as ReactMouseEvent } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useDoubleClickSlot } from './useDoubleClickSlot'

// A .tsx file, though it holds no JSX: only the components project has the DOM a hook renders in.
const press = (detail: number, timeStamp: number) => ({ detail, timeStamp }) as unknown as ReactMouseEvent

function setup() {
  const onCreate = vi.fn()
  const { result } = renderHook(() => useDoubleClickSlot<string>(onCreate))
  // Outside any grid, like the Day detail panel.
  const outside = document.createElement('aside')
  document.body.append(outside)
  const fire = (type: 'mousedown' | 'click' | 'dblclick', detail: number, timeStamp: number) => {
    const event = new MouseEvent(type, { bubbles: true, cancelable: true, detail })
    Object.defineProperty(event, 'timeStamp', { value: timeStamp })
    const reached = vi.fn()
    outside.addEventListener(type, reached)
    outside.dispatchEvent(event)
    return { event, reached }
  }
  return { onCreate, slot: () => result.current, fire }
}

afterEach(() => {
  document.body.replaceChildren()
})

describe('useDoubleClickSlot', () => {
  it('creates at the first press when the second lands outside the grid, and stops the double-click', () => {
    const { onCreate, slot, fire } = setup()
    slot().press(press(1, 0), 'pressed')
    const { reached } = fire('dblclick', 2, 1000)
    expect(onCreate).toHaveBeenCalledExactlyOnceWith('pressed')
    expect(reached).not.toHaveBeenCalled()
  })

  it('lets the double-click through once the press is over a second old', () => {
    const { onCreate, slot, fire } = setup()
    slot().press(press(1, 0), 'pressed')
    const { reached } = fire('dblclick', 2, 1001)
    expect(onCreate).not.toHaveBeenCalled()
    expect(reached).toHaveBeenCalled()
  })

  it('takes a press only once', () => {
    const { onCreate, slot, fire } = setup()
    slot().press(press(1, 0), 'pressed')
    fire('dblclick', 2, 100)
    fire('dblclick', 2, 200)
    expect(onCreate).toHaveBeenCalledOnce()
  })

  it('keeps the first press when the second is pressed too', () => {
    const { onCreate, slot, fire } = setup()
    slot().press(press(1, 0), 'pressed')
    slot().press(press(2, 100), 'landed')
    fire('dblclick', 2, 100)
    expect(onCreate).toHaveBeenCalledExactlyOnceWith('pressed')
  })

  it('forgets the press when a later first press does not reach the slot', () => {
    const { onCreate, slot, fire } = setup()
    slot().press(press(1, 0), 'pressed')
    fire('click', 1, 100)
    fire('dblclick', 2, 200)
    expect(onCreate).not.toHaveBeenCalled()
  })

  it('holds back only the second press of a recent double-click', () => {
    const { slot, fire } = setup()
    expect(fire('mousedown', 2, 0).event.defaultPrevented).toBe(false)
    expect(fire('click', 2, 0).reached).toHaveBeenCalled()

    slot().press(press(1, 0), 'pressed')
    expect(fire('mousedown', 2, 100).event.defaultPrevented).toBe(true)
    expect(fire('click', 2, 100).reached).not.toHaveBeenCalled()

    expect(fire('click', 2, 1001).reached).toHaveBeenCalled()
  })
})
