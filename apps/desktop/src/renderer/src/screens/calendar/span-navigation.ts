import type { EventsAgendaDays, EventsSpan } from '@anytype-calendar/events/domain'
import { localDate, shiftSpan, spanFor, switchDateFor } from '@renderer/snapshots/events'
import type { CalendarView } from '@renderer/types'

/** Each asks for another span. */
export interface CalendarNavigation {
  /** `date` is `YYYY-MM-DD`. */
  onSelectDate: (date: string) => void
  onView: (view: CalendarView) => void
  onPrev: () => void
  onNext: () => void
  onToday: () => void
}

interface SpanNavigationInputs {
  span: EventsSpan
  /** Monday is 0, Sunday 6. */
  weekStart: number
  agendaDays: EventsAgendaDays
  showSpan: (span: EventsSpan) => void
  /** Saves the view the next launch opens on. */
  saveView: (view: CalendarView) => void
}

export function spanNavigationFor({
  span,
  weekStart,
  agendaDays,
  showSpan,
  saveView,
}: SpanNavigationInputs): CalendarNavigation {
  const showAround = (date: string, view: CalendarView = span.kind) =>
    showSpan(spanFor(view, date, weekStart, agendaDays))
  // Read when an intent is used: a clock held by the caller can still say yesterday.
  const today = () => localDate(Date.now())
  return {
    onSelectDate: (date) => showAround(date),
    onView: (view) => {
      saveView(view)
      showAround(switchDateFor(span, today()), view)
    },
    onToday: () => showAround(today()),
    onPrev: () => showSpan(shiftSpan(span, -1)),
    onNext: () => showSpan(shiftSpan(span, 1)),
  }
}
