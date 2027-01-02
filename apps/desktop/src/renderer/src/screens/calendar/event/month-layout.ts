/* Where a week's objects are drawn: one segment per event per week, and the lane each
 * segment takes so a range keeps one vertical slot across every day it covers.
 *
 * Pure helpers over local `YYYY-MM-DD` dates, which compare in order as strings.
 */

import { lastDayOf } from '@renderer/dates/dates'
import type { CalendarEvent, DayColumn } from '@renderer/types'
import { objectKey } from './object-key'

/** Past this many lanes a week's segments are dropped and counted as `hidden` instead. */
export const MAX_LANES = 3

export interface EventSegment {
  event: CalendarEvent
  /** Column 0-6 in the week. */
  column: number
  /** Columns covered, at least 1. */
  span: number
  lane: number
  /** The range starts before this segment, so the bar is cut at the column's leading edge. */
  continuesBefore: boolean
  continuesAfter: boolean
  /** While its edge is pulled: where the drag started, or where a drop would draw it. */
  stretch?: 'source' | 'preview'
}

export interface WeekLayout {
  segments: EventSegment[]
  /** Lanes the week draws, so every cell reserves the same height. */
  lanes: number
  /** Events the lane cap dropped, per column. */
  hidden: number[]
}

/**
 * The lane order: long bars take the top lanes, a day's objects stack by time of day (all-day
 * first), and ties resolve the same way every read.
 */
function byDrawingOrder(a: EventSegment, b: EventSegment): number {
  return (
    a.column - b.column ||
    b.span - a.span ||
    a.event.date.localeCompare(b.event.date) ||
    (a.event.time ?? '').localeCompare(b.event.time ?? '') ||
    a.event.id.localeCompare(b.event.id)
  )
}

/**
 * `week` is seven consecutive days — a row of the month grid, or a week view's all-day band.
 * A month is read with a week of slack on each side, so the days a row borrows from the
 * adjacent months carry their objects too and a range crosses the edge unbroken.
 *
 * `maxLanes` is how many bars a row has room for; past it, segments are dropped and counted
 * in `hidden` instead.
 */
export function layOutWeek(events: CalendarEvent[], week: DayColumn[], maxLanes = MAX_LANES): WeekLayout {
  const segments: EventSegment[] = []

  for (const event of events) {
    const start = event.date
    const end = lastDayOf(event)
    const covered = week.flatMap((cell, index) => (start <= cell.date && cell.date <= end ? [index] : []))
    const first = covered[0]
    const last = covered[covered.length - 1]
    if (first === undefined || last === undefined) continue

    segments.push({
      event,
      column: first,
      span: last - first + 1,
      lane: 0,
      continuesBefore: start < week[first].date,
      continuesAfter: end > week[last].date,
    })
  }

  segments.sort(byDrawingOrder)

  const placed: EventSegment[] = []
  const hidden = week.map(() => 0)
  const taken: EventSegment[][] = []

  for (const segment of segments) {
    const overlaps = (other: EventSegment): boolean =>
      other.column < segment.column + segment.span && segment.column < other.column + other.span
    const lane = taken.findIndex((occupants) => !occupants.some(overlaps))

    if (lane === -1 && taken.length >= maxLanes) {
      for (let column = segment.column; column < segment.column + segment.span; column++) {
        hidden[column]++
      }
      continue
    }

    if (lane === -1) taken.push([])
    const index = lane === -1 ? taken.length - 1 : lane
    taken[index].push(segment)
    placed.push({ ...segment, lane: index })
  }

  return { segments: placed, lanes: taken.length, hidden }
}

/**
 * The week as a drop would leave it, `stretched` in place of the event it is pulled from. The
 * segment it is pulled in is kept too, as its `source`: the browser sends no `dragend` to an
 * element that was removed, so the handle held has to stay where it is until the drag ends.
 */
export function layOutStretchedWeek(
  events: CalendarEvent[],
  week: DayColumn[],
  stretched: CalendarEvent | null,
  maxLanes = MAX_LANES,
): WeekLayout {
  if (!stretched) return layOutWeek(events, week, maxLanes)
  const key = objectKey(stretched)
  const isPulled = (event: CalendarEvent): boolean => objectKey(event) === key
  const layout = layOutWeek(
    events.map((event) => (isPulled(event) ? stretched : event)),
    week,
    maxLanes,
  )
  const segments = layout.segments.map(
    (segment): EventSegment => (isPulled(segment.event) ? { ...segment, stretch: 'preview' } : segment),
  )
  const [source] = layOutWeek(events.filter(isPulled), week).segments
  if (source) segments.push({ ...source, stretch: 'source' })
  return { ...layout, segments }
}

/** The preview is another element than the source, which keeps the event's own key. */
export function segmentKey({ event, stretch }: EventSegment): string {
  return stretch === 'preview' ? `${objectKey(event)}\npreview` : objectKey(event)
}
