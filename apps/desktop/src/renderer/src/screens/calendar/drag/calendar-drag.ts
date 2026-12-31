/* What a drag in the calendar carries, and where it lands for a slot under the pointer. Pure,
 * so `useCalendarDrag` is left with the browser's drag and drop and reading the pointer.
 */

import { addDays, daysBetween, endsAtMidnight, lastDayOf } from '@renderer/dates/dates'
import { movedPlacement, resizedPlacement, type TimedPlacement } from '@renderer/screens/calendar/time-grid/time-grid'
import type { CalendarEvent, CalendarSlot } from '@renderer/types'

export type CalendarGrab =
  /** A bar spans several days, and the day of it held is the one that lands where it is dropped. */
  | { at: 'day'; date: string }
  /** A box in the hour grid, in `date`'s column: `held` is how many minutes below its start, as it is `drawn`. */
  | { at: 'time'; date: string; held: number; drawn: TimedPlacement }

export type CalendarDragged =
  | { kind: 'move'; event: CalendarEvent; grab: CalendarGrab }
  /** Pulling the end of a box in `date`'s column of the hour grid. */
  | { kind: 'resize'; event: CalendarEvent; date: string; drawn: TimedPlacement }
  /** Pulling the start or the end of a bar, by whole days. */
  | { kind: 'bar-start'; event: CalendarEvent }
  | { kind: 'bar-end'; event: CalendarEvent }

/** What a drop asks for: where the object now starts, or for a `resize` where it now ends. */
export interface CalendarDropEdit {
  kind: 'move' | 'resize' | 'resize-start'
  slot: CalendarSlot
}

/** Whether a month cell or a day of the all-day band takes it: bars, by the day. */
export function takesByDay(dragged: CalendarDragged): boolean {
  return (
    dragged.kind === 'bar-start' || dragged.kind === 'bar-end' || (dragged.kind === 'move' && dragged.grab.at === 'day')
  )
}

/** Whether a column of the hour grid takes it: boxes, by the minute. */
export function takesByTime(dragged: CalendarDragged): boolean {
  return !takesByDay(dragged)
}

/**
 * The event as pulling that edge onto `day` (`YYYY-MM-DD`) leaves it; null where the edge
 * stays on the day it is drawn on. The end is pulled to the last day drawn, which for a To at
 * midnight is the day before the date it holds.
 */
export function stretchedEvent(edge: 'start' | 'end', event: CalendarEvent, day: string): CalendarEvent | null {
  return edge === 'start' ? startStretched(event, day) : endStretched(event, day)
}

function startStretched(event: CalendarEvent, day: string): CalendarEvent | null {
  const last = lastDayOf(event)
  const invertsOnLast = !event.allDay && last === event.until && (event.end ?? '') < (event.time ?? '')
  const latest = invertsOnLast ? addDays(last, -1) : last
  const date = day < latest ? day : latest
  return date === event.date ? null : { ...event, date }
}

function endStretched(event: CalendarEvent, day: string): CalendarEvent | null {
  // An object with no To gets one at its From's time of day.
  const end = event.allDay ? undefined : event.until === undefined ? event.time : event.end
  const atMidnight = end === '00:00'
  const invertsOnFirst = !atMidnight && end !== undefined && end < (event.time ?? '')
  const earliest = invertsOnFirst ? addDays(event.date, 1) : event.date
  const last = day > earliest ? day : earliest
  if (last === lastDayOf(event)) return null
  return { ...event, until: atMidnight ? addDays(last, 1) : last, ...(end === undefined ? {} : { end }) }
}

/**
 * Where a drag in the hour grid lands with the pointer at `slot`: a move on the day under the
 * pointer, a resize on its own. Null for a drag the hour grid does not take.
 */
export function timedLanding(
  dragged: CalendarDragged | null,
  slot: CalendarSlot | null,
): ({ date: string } & TimedPlacement) | null {
  if (!dragged || slot?.minute == null) return null
  if (dragged.kind === 'resize') {
    const { date, drawn, event } = dragged
    return { date, ...resizedPlacement(drawn.startMinute, slot.minute, endsAtMidnight(event)) }
  }
  if (dragged.kind !== 'move' || dragged.grab.at !== 'time') return null
  return { date: slot.date, ...movedPlacement(dragged.grab.drawn, dragged.grab.held, slot.minute) }
}

/** The edit a drop at `slot` asks for; null where it would leave the object where it is. */
export function dropEdit(dragged: CalendarDragged, slot: CalendarSlot): CalendarDropEdit | null {
  if (dragged.kind === 'bar-start') {
    const stretched = stretchedEvent('start', dragged.event, slot.date)
    return stretched && { kind: 'resize-start', slot: { date: stretched.date, minute: null } }
  }
  if (dragged.kind === 'bar-end') {
    const until = stretchedEvent('end', dragged.event, slot.date)?.until
    return until === undefined ? null : { kind: 'resize', slot: { date: until, minute: null } }
  }
  if (dragged.kind === 'move' && dragged.grab.at === 'day') {
    const delta = daysBetween(dragged.grab.date, slot.date)
    return delta === 0 ? null : { kind: 'move', slot: { date: addDays(dragged.event.date, delta), minute: null } }
  }
  const landed = timedLanding(dragged, slot)
  if (!landed) return null
  if (dragged.kind === 'resize') {
    return landed.endMinute === dragged.drawn.endMinute
      ? null
      : { kind: 'resize', slot: { date: landed.date, minute: landed.endMinute } }
  }
  const { grab } = dragged
  const stays = grab.at === 'time' && landed.date === grab.date && landed.startMinute === grab.drawn.startMinute
  return stays ? null : { kind: 'move', slot: { date: landed.date, minute: landed.startMinute } }
}

/**
 * Whether the pointer at `a` and at `b` lands the drag in the same place: in the hour grid a
 * slot is read to the minute, but only a quarter hour moves where the drag lands.
 */
export function sameLanding(dragged: CalendarDragged | null, a: CalendarSlot | null, b: CalendarSlot | null): boolean {
  if (a === null || b === null) return a === b
  const landedA = timedLanding(dragged, a)
  const landedB = timedLanding(dragged, b)
  if (landedA && landedB) {
    return (
      landedA.date === landedB.date &&
      landedA.startMinute === landedB.startMinute &&
      landedA.endMinute === landedB.endMinute
    )
  }
  return a.date === b.date && a.minute === b.minute
}

/** Which of `count` equal columns, side by side across `width` pixels, is `offset` pixels in. */
export function columnAt(offset: number, width: number, count: number): number {
  return Math.min(Math.max(Math.floor((offset / width) * count), 0), count - 1)
}
