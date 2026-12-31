import type { CalendarEvent } from '@renderer/types'
import { act, renderHook } from '@testing-library/react'
import type { DragEvent } from 'react'
import { describe, expect, it } from 'vitest'
import { useCalendarDrag } from './useCalendarDrag'

const EVENT: CalendarEvent = {
  id: 'ob_1',
  title: 'Trip',
  type: 'sp_1:task',
  space: 'sp_1',
  rank: 0,
  date: '2026-11-11',
  allDay: true,
  details: [],
}

const dragStart = {
  clientX: 0,
  currentTarget: { getBoundingClientRect: () => ({ left: 0, width: 100 }) },
  stopPropagation: () => {},
  dataTransfer: { setData: () => {}, setDragImage: () => {} },
} as unknown as DragEvent

function keyWhileDragging(event: CalendarEvent): string | null {
  const { result } = renderHook(() =>
    useCalendarDrag({ onMove: () => {}, onResize: () => {}, onResizeStart: () => {} }),
  )
  act(() => result.current.bar(event, event.date, 1).onDragStart(dragStart))
  return result.current.draggingKey
}

describe('useCalendarDrag', () => {
  it('tells the dragged object apart from one with the same id in another space', () => {
    expect(keyWhileDragging(EVENT)).not.toBe(keyWhileDragging({ ...EVENT, space: 'sp_2' }))
  })
})
