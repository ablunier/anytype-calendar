/* What the calendar's detail panel has open, against the events of the span on screen. */

import type { CalendarEvent, DetailTarget } from '@renderer/types'

/**
 * `open` with its event as the span holds it now: ticked, moved, or read again since. An event
 * the span no longer holds, such as one an edit moved out of it, stays as last seen. The same
 * object is returned when nothing changed. `events` are those drawn.
 */
export function latestDetail(open: DetailTarget | null, events: CalendarEvent[] | null): DetailTarget | null {
  if (open?.kind !== 'event') return open
  const latest = events?.find((event) => isSameObject(event, open.event))
  return latest === undefined || latest === open.event ? open : { kind: 'event', event: latest }
}

/**
 * Whether the open event has gone from the grid because its sources are hidden: the span holds
 * it (`loaded`) but it is not drawn (`shown`). One the span does not hold at all is not hidden.
 */
export function isDetailHidden(
  open: DetailTarget | null,
  loaded: CalendarEvent[] | null,
  shown: CalendarEvent[] | null,
): boolean {
  if (open?.kind !== 'event') return false
  const holds = (events: CalendarEvent[] | null): boolean =>
    events?.some((event) => isSameObject(event, open.event)) ?? false
  return holds(loaded) && !holds(shown)
}

function isSameObject(a: CalendarEvent, b: CalendarEvent): boolean {
  return a.id === b.id && a.space === b.space
}
