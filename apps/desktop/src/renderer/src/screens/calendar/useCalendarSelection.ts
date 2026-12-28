import type { EventsSpan } from '@anytype-calendar/events/domain'
import { anchorOf } from '@renderer/lib/events'
import { isDetailHidden, latestDetail } from '@renderer/lib/open-detail'
import type { CalendarEvent, CalendarSlot, DetailTarget, MonthCell } from '@renderer/types'
import { useState } from 'react'

export interface CalendarSelectionInputs {
  span: EventsSpan
  /** `YYYY-MM-DD`. */
  today: string
  /** The month's days; empty in the other views. */
  cells: MonthCell[]
  /** Every event of the span, those of hidden sources included; null until it has been read. */
  loadedEvents: CalendarEvent[] | null
  /** Those drawn. */
  events: CalendarEvent[] | null
}

export interface CalendarSelectionState {
  /** What the panel shows; null when it is closed. */
  detail: DetailTarget | null
  /** `YYYY-MM-DD`, or null when no day is selected. */
  selectedDate: string | null
  /** The day of the month that owns the month grid's single tab stop. */
  focusedDay: number
  /** Where the create dialog is open; null when it is closed. */
  creating: CalendarSlot | null
  /** `date` is the day the event was opened from, `YYYY-MM-DD`, where it was opened from one. */
  openEvent: (event: CalendarEvent, date?: string) => void
  /** Opens the day's panel too. `date` is `YYYY-MM-DD`. */
  selectDate: (date: string) => void
  closeDetail: () => void
  focusDay: (day: number) => void
  openCreate: (slot: CalendarSlot) => void
  /** Closes the create dialog opened at `slot`, and not one opened since. */
  closeCreate: (slot: CalendarSlot) => void
}

/** Another span starts with no day selected, no panel and no create dialog. */
export function useCalendarSelection({
  span,
  today,
  cells,
  loadedEvents,
  events,
}: CalendarSelectionInputs): CalendarSelectionState {
  const [openDetail, setDetail] = useState<DetailTarget | null>(null)
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const firstFocusedDay = (): number => cells.find((cell) => !cell.outside && cell.date === today)?.day ?? 1
  const [focusedDay, setFocusedDay] = useState(firstFocusedDay)
  const [creating, setCreating] = useState<CalendarSlot | null>(null)

  /* Both adjusted during render rather than in an effect, so no frame draws the old span's
   * selection on the new one. The open event is kept as last seen, so its panel still shows an
   * edit that took it out of the span: that is drawn while the write is in flight, and the span
   * read after it no longer holds the object. */
  const spanKey = `${span.kind}-${anchorOf(span)}`
  const [shownSpanKey, setShownSpanKey] = useState(spanKey)
  const latest = latestDetail(openDetail, events)
  if (spanKey !== shownSpanKey) {
    setShownSpanKey(spanKey)
    setDetail(null)
    setSelectedDate(null)
    setFocusedDay(firstFocusedDay())
    setCreating(null)
  } else if (latest !== openDetail) {
    setDetail(latest)
  }

  return {
    // Only not drawn, rather than closed: showing the source again brings the panel back.
    detail: isDetailHidden(latest, loadedEvents, events) ? null : latest,
    selectedDate,
    focusedDay,
    creating,
    openEvent: (event, date) => {
      if (date !== undefined) setSelectedDate(date)
      setDetail({ kind: 'event', event })
    },
    selectDate: (date) => {
      setSelectedDate(date)
      setDetail({ kind: 'day', date })
    },
    closeDetail: () => setDetail(null),
    focusDay: setFocusedDay,
    openCreate: setCreating,
    closeCreate: (slot) => setCreating((open) => (open === slot ? null : open)),
  }
}
