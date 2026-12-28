/* What the calendar's main area shows: a message, or the view of the span on screen. Pure and
 * translation-free; `CalendarMain` draws it. */

import type { AgendaDay } from '@renderer/screens/calendar/agenda/agenda'
import type { CalendarEvent, CalendarView, SyncDetail, SyncView } from '@renderer/types'

export type MainArea =
  /** No chosen type sits in a chosen space, and no calendar is subscribed to. */
  | { kind: 'nothing-chosen' }
  | { kind: 'everything-hidden' }
  | { kind: 'read-failed'; detail: SyncDetail | undefined }
  | { kind: 'empty-month' }
  | { kind: 'empty-agenda' }
  /** The agenda has not been read yet, and has no grid to draw meanwhile. */
  | { kind: 'agenda-pending' }
  | { kind: 'agenda'; days: AgendaDay[] }
  | { kind: 'month'; events: CalendarEvent[] }
  /** The week and the day, which one grid draws. */
  | { kind: 'time-grid'; events: CalendarEvent[] }

export interface MainAreaInputs {
  view: CalendarView
  tracksAnything: boolean
  everythingHidden: boolean
  status: SyncView
  /** Those to draw; null until the span has been read. */
  events: CalendarEvent[] | null
  /** Built by `buildAgenda` from `events`; null in the other views. */
  agenda: AgendaDay[] | null
  /** Whether a double-click on an empty day would create an object. */
  canCreate: boolean
}

export function mainAreaFor({
  view,
  tracksAnything,
  everythingHidden,
  status,
  events,
  agenda,
  canCreate,
}: MainAreaInputs): MainArea {
  if (!tracksAnything) return { kind: 'nothing-chosen' }
  if (everythingHidden) return { kind: 'everything-hidden' }
  if (events === null && status.state === 'error') return { kind: 'read-failed', detail: status.detail }

  switch (view) {
    case 'agenda':
      if (agenda === null) return { kind: 'agenda-pending' }
      return agenda.every(({ rows }) => rows.length === 0) ? { kind: 'empty-agenda' } : { kind: 'agenda', days: agenda }
    case 'month':
      // Where objects can be created an empty month is still drawn: it takes a day to double-click.
      return events?.length === 0 && !canCreate ? { kind: 'empty-month' } : { kind: 'month', events: events ?? [] }
    case 'week':
    case 'day':
      // Drawn even when empty: its hours are the point.
      return { kind: 'time-grid', events: events ?? [] }
  }
}
