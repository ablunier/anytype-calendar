/* What the calendar's main area shows: a message, or the view of the span on screen. Pure and
 * translation-free; `CalendarMain` draws it. */

import type { EventsSpan } from '@anytype-calendar/events/domain'
import { buildMonthGrid, buildWeek, dayLabel, monthLabel, rangeLabel } from '@renderer/dates/dates'
import { type AgendaDay, buildAgenda } from '@renderer/screens/calendar/agenda/agenda'
import { anchorOf, spanCovers, spanDays } from '@renderer/snapshots/events'
import type { CalendarEvent, DayColumn, MonthCell, SyncDetail, SyncView } from '@renderer/types'

export type MainAreaContent =
  /** No chosen type sits in a chosen space, and no calendar is subscribed to. */
  | { kind: 'nothing-chosen' }
  | { kind: 'everything-hidden' }
  | { kind: 'read-failed'; detail: SyncDetail | undefined }
  | { kind: 'empty-month'; offersToday: boolean }
  | { kind: 'empty-agenda'; weeks: number; startsToday: boolean; offersToday: boolean }
  /** The agenda has not been read yet, and has no grid to draw meanwhile. */
  | { kind: 'agenda-pending' }
  /** `start` is `YYYY-MM-DD`. */
  | { kind: 'agenda'; start: string; days: AgendaDay[] }
  | { kind: 'month'; cells: MonthCell[]; events: CalendarEvent[] }
  /** The week and the day, which one grid draws. */
  | { kind: 'time-grid'; days: DayColumn[]; events: CalendarEvent[] }

/** `label` is the span's name, as the navigator shows it. */
export type MainArea = MainAreaContent & { label: string }

export interface MainAreaInputs {
  span: EventsSpan
  tracksAnything: boolean
  everythingHidden: boolean
  status: SyncView
  /** Those to draw; null until the span has been read. */
  events: CalendarEvent[] | null
  /** Whether a double-click on an empty day would create an object. */
  canCreate: boolean
  /** `YYYY-MM-DD`. */
  today: string
  /** Minutes from midnight. */
  nowMinute: number
  weekStart: number
  locale: string
}

export function mainAreaFor(inputs: MainAreaInputs): MainArea {
  const { span, weekStart, locale } = inputs
  return { ...contentFor(inputs), label: labelFor(span, weekStart, locale) }
}

function contentFor({
  span,
  tracksAnything,
  everythingHidden,
  status,
  events,
  canCreate,
  today,
  nowMinute,
  weekStart,
}: MainAreaInputs): MainAreaContent {
  if (!tracksAnything) return { kind: 'nothing-chosen' }
  if (everythingHidden) return { kind: 'everything-hidden' }
  if (events === null && status.state === 'error') return { kind: 'read-failed', detail: status.detail }

  switch (span.kind) {
    case 'agenda': {
      if (events === null) return { kind: 'agenda-pending' }
      const start = anchorOf(span)
      const days = buildAgenda(events, span, today, nowMinute)
      if (days.some(({ rows }) => rows.length > 0)) return { kind: 'agenda', start, days }
      return {
        kind: 'empty-agenda',
        weeks: span.days / 7,
        startsToday: start === today,
        offersToday: !spanCovers(span, today),
      }
    }
    case 'month':
      // Where objects can be created an empty month is still drawn: it takes a day to double-click.
      if (events?.length === 0 && !canCreate) return { kind: 'empty-month', offersToday: !spanCovers(span, today) }
      return { kind: 'month', cells: buildMonthGrid(span.year, span.month, weekStart), events: events ?? [] }
    case 'week':
      // Drawn even when empty: its hours are the point.
      return { kind: 'time-grid', days: buildWeek(anchorOf(span), weekStart), events: events ?? [] }
    case 'day':
      return { kind: 'time-grid', days: [{ date: anchorOf(span), outside: false }], events: events ?? [] }
  }
}

function labelFor(span: EventsSpan, weekStart: number, locale: string): string {
  switch (span.kind) {
    case 'month':
      return monthLabel(span.year, span.month, locale)
    case 'day':
      return dayLabel(anchorOf(span), locale)
    case 'week': {
      const days = buildWeek(anchorOf(span), weekStart)
      return rangeLabel(days[0]?.date ?? '', days[days.length - 1]?.date ?? '', locale)
    }
    case 'agenda': {
      const { first, last } = spanDays(span)
      return rangeLabel(first, last, locale)
    }
  }
}
