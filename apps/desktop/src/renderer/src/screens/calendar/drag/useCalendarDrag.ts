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
  takesByDay,
  takesByTime,
  timedLanding,
} from './calendar-drag'

/**
 * The app's own type rather than `text/plain`: Chromium starts no drag without some data, and
 * a text field would paste plain text dropped on it. What is dragged stays in React state.
 */
const DRAG_TYPE = 'application/x-anytype-calendar'

/* The hour grid's ghost bar is its preview, so its drags show no image of their own. Made
 * ahead of any drag: an image that has not loaded by `dragstart` is not used. */
const NO_IMAGE = new Image()
NO_IMAGE.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='

export interface CalendarDropTarget {
  onDragOver: (drag: DragEvent) => void
  onDragLeave: (drag: DragEvent) => void
  onDrop: (drag: DragEvent) => void
}

/** What something draggable spreads on itself. */
export interface CalendarDraggable {
  draggable: true
  onDragStart: (drag: DragEvent) => void
  onDragEnd: () => void
}

/** Where the drag of a box would leave it, for the hour grid to draw. */
export interface CalendarDragPreview extends TimedPlacement {
  event: CalendarEvent
  /** The column it is drawn in. */
  date: string
}

export interface CalendarDrag {
  /** The event being dragged, so it can be drawn as lifted. */
  draggingKey: string | null
  /** The day under the pointer, while it is over a day target, to mark where the drop lands. */
  overDate: string | null
  /** While a box, or the end of one, is over the hour grid. */
  preview: CalendarDragPreview | null
  /** A bar over `span` equal day columns from `date`'s: moved by the day it is held by. */
  bar: (event: CalendarEvent, date: string, span: number) => CalendarDraggable
  /** A box of the hour grid, in `date`'s column as it is `drawn`: moved to another time or day. */
  box: (event: CalendarEvent, date: string, drawn: TimedPlacement) => CalendarDraggable
  /** The bottom edge of that box, inside it: pulled to end it at another time. */
  boxEnd: (event: CalendarEvent, date: string, drawn: TimedPlacement) => CalendarDraggable
  /** What a month cell spreads on itself: it takes bars, by the day. */
  dayTarget: (date: string) => CalendarDropTarget
  /**
   * What a row of equal day columns spreads on itself, such as the all-day band: it takes bars,
   * by the column under the pointer, so a bar drawn over the row takes the drop too.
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
}

/**
 * Every drag of the calendar, by native drag and drop: the browser starts it, ends it, and
 * cancels it on Escape or a drop on nothing that takes it. Held by the screen rather than by a
 * grid, so a drag can start outside the grid it lands on.
 */
export function useCalendarDrag({ onMove, onResize }: CalendarDragActions): CalendarDrag {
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
  }

  const target = (
    takes: (candidate: CalendarDragged) => boolean,
    locate: (drag: DragEvent) => CalendarSlot,
  ): CalendarDropTarget => ({
    onDragOver: (drag) => {
      if (!dragged || !takes(dragged)) return
      drag.preventDefault()
      drag.dataTransfer.dropEffect = 'move'
      // Redrawn only when where it lands moves: the screen holds this state, not the grid.
      const slot = locate(drag)
      if (!sameLanding(dragged, over, slot)) setOver(slot)
    },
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
  })

  const draggable = (grab: (drag: DragEvent) => CalendarDragged): CalendarDraggable => ({
    draggable: true,
    onDragStart: (drag) => {
      const next = grab(drag)
      drag.dataTransfer.effectAllowed = 'move'
      drag.dataTransfer.setData(DRAG_TYPE, objectKey(next.event))
      if (takesByTime(next)) drag.dataTransfer.setDragImage(NO_IMAGE, 0, 0)
      setDragged(next)
    },
    onDragEnd: end,
  })

  const landing = timedLanding(dragged, over)

  return {
    draggingKey: dragged ? objectKey(dragged.event) : null,
    overDate: over?.minute === null ? over.date : null,
    preview: dragged && landing ? { event: dragged.event, ...landing } : null,
    bar: (event, date, span) =>
      draggable((drag) => {
        const { left, width } = drag.currentTarget.getBoundingClientRect()
        const held = addDays(date, columnAt(drag.clientX - left, width, span))
        return { kind: 'move', event, grab: { at: 'day', date: held } }
      }),
    box: (event, date, drawn) =>
      draggable((drag) => {
        // The box is as tall as the minutes it is drawn over.
        const { top, height } = drag.currentTarget.getBoundingClientRect()
        const held = ((drag.clientY - top) / height) * (drawn.endMinute - drawn.startMinute)
        return { kind: 'move', event, grab: { at: 'time', date, held, drawn } }
      }),
    boxEnd: (event, date, drawn) => {
      const edge = draggable(() => ({ kind: 'resize', event, date, drawn }))
      return {
        ...edge,
        onDragStart: (drag) => {
          // The box's own handler would take it for a move.
          drag.stopPropagation()
          edge.onDragStart(drag)
        },
      }
    },
    dayTarget: (date) => target(takesByDay, () => ({ date, minute: null })),
    rowTarget: (dates) =>
      target(takesByDay, (drag) => {
        const { left, width } = drag.currentTarget.getBoundingClientRect()
        return { date: dates[columnAt(drag.clientX - left, width, dates.length)] ?? '', minute: null }
      }),
    timeTarget: (date) =>
      target(takesByTime, (drag) => {
        const { top, height } = drag.currentTarget.getBoundingClientRect()
        return { date, minute: Math.round(minuteAt(drag.clientY - top, height)) }
      }),
  }
}
