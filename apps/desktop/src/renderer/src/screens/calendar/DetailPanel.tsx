import { IconButton } from '@renderer/components/ui'
import { eventsOnDay, lastDayOf } from '@renderer/lib/calendar'
import type { CalendarEvent, CalendarSource, DetailTarget, Space } from '@renderer/types'
import type { EventsRescheduleRequest } from '@shared/ipc'
import { useTranslation } from 'react-i18next'
import { DayDetail } from './DayDetail'
import { type DatePickerSettings, EventDetail, FeedEventDetail } from './EventDetail'

export interface DetailPanelProps {
  detail: DetailTarget
  events: CalendarEvent[]
  typesByKey: Map<string, CalendarSource>
  spacesByKey: Map<string, Space>
  /** Why the calendar cannot write to Anytype; null when it can. */
  readOnlyReason: string | null
  picker: DatePickerSettings
  /** The first and last day, `YYYY-MM-DD`, of the span on screen. */
  shownDays: { first: string; last: string }
  onClose: () => void
  onOpenEvent: (event: CalendarEvent) => void
  onSetDone: (event: CalendarEvent, done: boolean) => void
  onReschedule: (request: EventsRescheduleRequest) => void
  /** `date` is `YYYY-MM-DD`. */
  onGoToDate: (date: string) => void
}

export function DetailPanel({
  detail,
  events,
  typesByKey,
  spacesByKey,
  readOnlyReason,
  picker,
  shownDays,
  onClose,
  onOpenEvent,
  onSetDone,
  onReschedule,
  onGoToDate,
}: DetailPanelProps): React.JSX.Element {
  const { t } = useTranslation()
  /* The event as it is now, not as it was when opened: ticked, moved, or read again since. It
   * is kept as last seen once the span no longer holds it, e.g. after a move out of the span. */
  const event =
    detail.kind === 'event'
      ? (events.find(({ id, space }) => id === detail.event.id && space === detail.event.space) ?? detail.event)
      : null
  // What the panel holds of one event, such as an expanded text or its scroll, is not carried to the next.
  const eventKey = event && `${event.space}:${event.id}`
  return (
    <aside
      aria-label={
        detail.kind === 'event' ? t('calendar.detailPanel.eventDetailLabel') : t('calendar.detailPanel.dayDetailLabel')
      }
      className="flex w-panel shrink-0 flex-col border-l border-line-subtle bg-surface-card"
    >
      <div className="flex h-topbar shrink-0 items-center justify-end border-b border-line-subtle pr-12 pl-16">
        <IconButton icon="x" label={t('calendar.detailPanel.close')} onClick={onClose} />
      </div>

      {event?.feed ? (
        <FeedEventDetail key={eventKey} event={event} feed={event.feed} />
      ) : event ? (
        <EventDetail
          key={eventKey}
          event={event}
          type={typesByKey.get(event.type)}
          spacesByKey={spacesByKey}
          readOnlyReason={readOnlyReason}
          picker={picker}
          onSetDone={(done) => onSetDone(event, done)}
          onReschedule={onReschedule}
          {...(event.date > shownDays.last || lastDayOf(event) < shownDays.first
            ? { onGoToDate: () => onGoToDate(event.date) }
            : {})}
        />
      ) : detail.kind === 'day' ? (
        <DayDetail
          date={detail.date}
          events={eventsOnDay(events, detail.date)}
          typesByKey={typesByKey}
          onOpenEvent={onOpenEvent}
        />
      ) : null}
    </aside>
  )
}
