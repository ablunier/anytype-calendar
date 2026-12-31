import { addDays } from '@renderer/dates/dates'
import { objectKey } from '@renderer/screens/calendar/event/object-key'
import { minuteAt, type TimedPlacement } from '@renderer/screens/calendar/time-grid/time-grid'
import type { CalendarEvent, CalendarSlot } from '@renderer/types'
import { type DragEvent, useState } from 'react'
import {
  type CalendarDragged,
  columnAt,
  dropEdit,
  sameLanding,
  stretchedEvent,
  takesByDay,
  takesByTime,
  timedLanding,
} from './calendar-drag'

/**
 * The app's own type rather than `text/plain`: Chromium starts no drag without some data, and
 * a text field would paste plain text dropped on it. What is dragged stays in React state.
 */
const DRAG_TYPE = 'application/x-anytype-calendar'

/* The hour grid's ghost box and a pulled bar are their own previews, so those drags show no image. Made
 * ahead of any drag: an image that has not loaded by `dragstart` is not used. */
const NO_IMAGE = new Image()
NO_IMAGE.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='

export interface CalendarDropTarget {
  onDragEnter: (drag: DragEvent) => void
  onDragOver: (drag: DragEvent) => void
  onDragLeave: (drag: DragEvent) => void
  onDrop: (drag: DragEvent) => void
}

export interface CalendarDraggable {
  draggable: true
  onDragStart: (drag: DragEvent) => void
  onDragEnd: () => void
}

export interface CalendarDragPreview extends TimedPlacement {
  event: CalendarEvent
  /** The column it is drawn in. */
  date: string
}

export interface CalendarDrag {
  /** The event being dragged, so it can be drawn as lifted. */
  draggingKey: string | null
  /** The event as a drop would leave it, while an edge of its bar is pulled onto another day. */
  stretched: CalendarEvent | null
  /** The day under the pointer, while it is over a day target, to mark where the drop lands. */
  overDate: string | null
  /** While a box, or the end of one, is over the hour grid. */
  preview: CalendarDragPreview | null
  /** A bar over `span` equal day columns from `date`'s: moved by the day it is held by. */
  bar: (event: CalendarEvent, date: string, span: number) => CalendarDraggable
  /** The leading edge of that bar, inside it: pulled to start it on another day. */
  barStart: (event: CalendarEvent) => CalendarDraggable
  /** Its trailing edge: pulled to end it on another day. */
  barEnd: (event: CalendarEvent) => CalendarDraggable
  /** A box of the hour grid, in `date`'s column as it is `drawn`: moved to another time or day. */
  box: (event: CalendarEvent, date: string, drawn: TimedPlacement) => CalendarDraggable
  /** The bottom edge of that box, inside it: pulled to end it at another time. */
  boxEnd: (event: CalendarEvent, date: string, drawn: TimedPlacement) => CalendarDraggable
  /**
   * What a row of equal day columns spreads on itself, a month's week or the all-day band: it
   * takes bars, by the column under the pointer, so a bar drawn over the row takes the drop too.
   */
  rowTarget: (dates: string[]) => CalendarDropTarget
  /**
   * What a day's column of the hour grid spreads on its 24-hour canvas: it takes boxes, by the
   * minute under the pointer. Spread on the element the boxes are drawn in, so the pointer over
   * one is over the column too.
   */
  timeTarget: (date: string) => CalendarDropTarget
}

export interface CalendarDragActions {
  /** `slot` is where it now starts. */
  onMove: (event: CalendarEvent, slot: CalendarSlot) => void
  /** `slot` is where it now ends. */
  onResize: (event: CalendarEvent, slot: CalendarSlot) => void
  /** `slot` is where it now starts, its end staying where it is. */
  onResizeStart: (event: CalendarEvent, slot: CalendarSlot) => void
}

/**
 * Every drag of the calendar, by native drag and drop: the browser starts it, ends it, and
 * cancels it on Escape or a drop on nothing that takes it. Held by the screen rather than by a
 * grid, so a drag can start outside the grid it lands on.
 */
export function useCalendarDrag({ onMove, onResize, onResizeStart }: CalendarDragActions): CalendarDrag {
  const [dragged, setDragged] = useState<CalendarDragged | null>(null)
  const [over, setOver] = useState<CalendarSlot | null>(null)

  const end = (): void => {
    setDragged(null)
    setOver(null)
  }

  const land = (landed: CalendarDragged, slot: CalendarSlot): void => {
    const edit = dropEdit(landed, slot)
    if (edit?.kind === 'move') onMove(landed.event, edit.slot)
    else if (edit?.kind === 'resize') onResize(landed.event, edit.slot)
    else if (edit?.kind === 'resize-start') onResizeStart(landed.event, edit.slot)
  }

  const target = (
    takes: (candidate: CalendarDragged) => boolean,
    locate: (drag: DragEvent) => CalendarSlot,
  ): CalendarDropTarget => {
    const accept = (drag: DragEvent): void => {
      if (!dragged || !takes(dragged)) return
      drag.preventDefault()
      drag.dataTransfer.dropEffect = 'move'
      // Redrawn only when where it lands moves: the screen holds this state, not the grid.
      const slot = locate(drag)
      if (!sameLanding(dragged, over, slot)) setOver(slot)
    }
    return {
      // Entering is taken too: a preview can slide a new element under a pointer that then lets go.
      onDragEnter: accept,
      onDragOver: accept,
      onDragLeave: (drag) => {
        // Leaving for one of its own children is not leaving it.
        if (!drag.currentTarget.contains(drag.relatedTarget as Node | null)) setOver(null)
      },
      onDrop: (drag) => {
        if (!dragged || !takes(dragged)) return
        drag.preventDefault()
        land(dragged, locate(drag))
        // The source may be gone by now, moved by the edit, and fire no `dragend` of its own.
        end()
      },
    }
  }

  const draggable = (grab: (drag: DragEvent) => CalendarDragged): CalendarDraggable => ({
    draggable: true,
    onDragStart: (drag) => {
      // The innermost takes the drag: a box would take its own end's for a move.
      drag.stopPropagation()
      const next = grab(drag)
      drag.dataTransfer.effectAllowed = 'move'
      drag.dataTransfer.setData(DRAG_TYPE, objectKey(next.event))
      if (next.kind !== 'move' || next.grab.at === 'time') drag.dataTransfer.setDragImage(NO_IMAGE, 0, 0)
      setDragged(next)
    },
    onDragEnd: end,
  })

  const landing = timedLanding(dragged, over)
  const edge = dragged?.kind === 'bar-start' ? 'start' : dragged?.kind === 'bar-end' ? 'end' : null

  return {
    draggingKey: dragged ? objectKey(dragged.event) : null,
    stretched: dragged && edge && over ? stretchedEvent(edge, dragged.event, over.date) : null,
    overDate: over?.minute === null ? over.date : null,
    preview: dragged && landing ? { event: dragged.event, ...landing } : null,
    bar: (event, date, span) =>
      draggable((drag) => {
        const held = addDays(date, columnUnder(drag, span))
        return { kind: 'move', event, grab: { at: 'day', date: held } }
      }),
    barStart: (event) => draggable(() => ({ kind: 'bar-start', event })),
    barEnd: (event) => draggable(() => ({ kind: 'bar-end', event })),
    box: (event, date, drawn) =>
      draggable((drag) => {
        // The box is as tall as the minutes it is drawn over.
        const { top, height } = drag.currentTarget.getBoundingClientRect()
        const held = ((drag.clientY - top) / height) * (drawn.endMinute - drawn.startMinute)
        return { kind: 'move', event, grab: { at: 'time', date, held, drawn } }
      }),
    boxEnd: (event, date, drawn) => draggable(() => ({ kind: 'resize', event, date, drawn })),
    rowTarget: (dates) =>
      target(takesByDay, (drag) => ({ date: dates[columnUnder(drag, dates.length)] ?? '', minute: null })),
    timeTarget: (date) =>
      target(takesByTime, (drag) => {
        const { top, height } = drag.currentTarget.getBoundingClientRect()
        return { date, minute: Math.round(minuteAt(drag.clientY - top, height)) }
      }),
  }
}

/** Which of `count` equal columns across the element is under the pointer. */
function columnUnder(drag: DragEvent, count: number): number {
  const { left, width } = drag.currentTarget.getBoundingClientRect()
  return columnAt(drag.clientX - left, width, count)
}
