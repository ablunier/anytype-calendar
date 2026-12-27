import { useTimeFormatValue } from '@renderer/hooks/TimeFormatContext'
import { timeOn } from '@renderer/lib/agenda'
import { agendaTimeText } from '@renderer/lib/agenda-text'
import { eventHue, formatTime, longDate } from '@renderer/lib/calendar'
import type { CalendarEvent, CalendarSource } from '@renderer/types'
import { useTranslation } from 'react-i18next'
import { EventRow } from './EventRow'

export interface DayDetailProps {
  /** `YYYY-MM-DD`. */
  date: string
  events: CalendarEvent[]
  typesByKey: Map<string, CalendarSource>
  onOpenEvent: (event: CalendarEvent) => void
}

export function DayDetail({ date, events, typesByKey, onOpenEvent }: DayDetailProps): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const timeFormat = useTimeFormatValue()
  /* The same rule the agenda reads, so a timed range ends with "until" here too. */
  const timeOf = (event: CalendarEvent): string | undefined => {
    const time = timeOn(event, date)
    return time.kind === 'all-day'
      ? undefined
      : agendaTimeText(t, time, (hhmm) => formatTime(hhmm, timeFormat, i18n.language))
  }
  return (
    <div className="flex min-h-0 flex-col">
      <div className="px-16 pt-16 pb-8">
        <h2 className="mb-2 type-heading text-h4 text-ink-primary">{longDate(date, i18n.language)}</h2>
        <span className="type-numeral text-tiny text-ink-tertiary">
          {t('calendar.dayDetail.eventCount', { count: events.length })}
        </span>
      </div>
      <div className="overflow-auto px-8 pb-16">
        {events.map((event) => {
          const type = typesByKey.get(event.type)
          const timeText = timeOf(event)
          return (
            <EventRow
              key={event.id}
              title={event.title || t('common.untitled')}
              {...(timeText === undefined ? {} : { timeText, wideTime: true })}
              category={eventHue(event, type)}
              done={event.done}
              external={event.feed !== undefined}
              onClick={() => onOpenEvent(event)}
            />
          )
        })}
      </div>
    </div>
  )
}
