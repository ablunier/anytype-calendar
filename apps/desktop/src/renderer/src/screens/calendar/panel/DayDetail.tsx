import { longDate } from '@renderer/dates/dates'
import { compareOnDate, timeOn } from '@renderer/screens/calendar/agenda/agenda'
import { EventRow } from '@renderer/screens/calendar/event/EventRow'
import { objectKey } from '@renderer/screens/calendar/event/object-key'
import type { CalendarEvent, CalendarSource } from '@renderer/types'
import { useTranslation } from 'react-i18next'

export interface DayDetailProps {
  /** `YYYY-MM-DD`. */
  date: string
  events: CalendarEvent[]
  typesByKey: Map<string, CalendarSource>
  onOpenEvent: (event: CalendarEvent) => void
}

export function DayDetail({ date, events, typesByKey, onOpenEvent }: DayDetailProps): React.JSX.Element {
  const { t, i18n } = useTranslation()
  return (
    <div className="flex min-h-0 flex-col">
      <div className="px-16 pt-16 pb-8">
        <h2 className="mb-2 type-heading text-h4 text-ink-primary">{longDate(date, i18n.language)}</h2>
        <span className="type-numeral text-tiny text-ink-tertiary">
          {t('calendar.dayDetail.eventCount', { count: events.length })}
        </span>
      </div>
      <div className="overflow-auto px-8 pb-16">
        {[...events].sort(compareOnDate(date)).map((event) => (
          <EventRow
            key={objectKey(event)}
            event={event}
            source={typesByKey.get(event.type)}
            time={timeOn(event, date)}
            onClick={() => onOpenEvent(event)}
          />
        ))}
      </div>
    </div>
  )
}
