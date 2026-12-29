import type { EventsSpan } from '@anytype-calendar/events/domain'
import { Button, EmptyState } from '@renderer/components/ui'
import { AgendaList } from '@renderer/screens/calendar/agenda/AgendaList'
import type { CalendarDrag } from '@renderer/screens/calendar/drag/useCalendarDrag'
import { MonthGrid } from '@renderer/screens/calendar/month/MonthGrid'
import { TimeGrid } from '@renderer/screens/calendar/time-grid/TimeGrid'
import { anchorOf, spanCovers } from '@renderer/snapshots/events'
import { syncDetailText } from '@renderer/sync/sync-text'
import type { CalendarEvent, CalendarSlot, CalendarSource, DayColumn, MonthCell, Space } from '@renderer/types'
import { useTranslation } from 'react-i18next'
import type { MainArea } from './main-area'

export interface CalendarMainProps {
  /** Worked out by `mainAreaFor`. */
  area: MainArea
  span: EventsSpan
  /** The span's name, as the navigator shows it. */
  label: string
  /** How many weeks an agenda lists; 0 in the other views. */
  agendaWeeks: number
  /** The month's days; empty in the other views. */
  cells: MonthCell[]
  /** The week's seven days or the day's one; empty in the other views. */
  days: DayColumn[]
  typesByKey: Map<string, CalendarSource>
  spacesByKey: Map<string, Space>
  /** `YYYY-MM-DD`. */
  today: string
  /** Minutes from midnight. */
  nowMinute: number
  showWeekNumbers: boolean
  weekStart: number
  /** `YYYY-MM-DD`, or null when no day is selected. */
  selectedDate: string | null
  /** The day of the month that owns the month grid's single tab stop. */
  focusedDay: number
  onFocusDay: (day: number) => void
  /** `date` is `YYYY-MM-DD`. */
  onSelectDay: (date: string) => void
  /** `date` is the day the event was opened from, `YYYY-MM-DD`. */
  onOpenEvent: (event: CalendarEvent, date: string) => void
  /** The screen's drags. Null where objects cannot be moved. */
  drag: CalendarDrag | null
  onCreate: (slot: CalendarSlot) => void
  onOpenSettings: () => void
  onShowAll: () => void
  onReread: () => void
  onToday: () => void
}

export function CalendarMain({
  area,
  span,
  label,
  agendaWeeks,
  cells,
  days,
  typesByKey,
  spacesByKey,
  today,
  nowMinute,
  showWeekNumbers,
  weekStart,
  selectedDate,
  focusedDay,
  onFocusDay,
  onSelectDay,
  onOpenEvent,
  drag,
  onCreate,
  onOpenSettings,
  onShowAll,
  onReread,
  onToday,
}: CalendarMainProps): React.JSX.Element | null {
  const { t } = useTranslation()
  const anchor = anchorOf(span)

  const backToToday = spanCovers(span, today) ? undefined : (
    <Button variant="secondary" size="sm" onClick={onToday}>
      {t('calendar.backToToday')}
    </Button>
  )

  switch (area.kind) {
    case 'nothing-chosen':
      return (
        <CenteredMessage
          icon="sliders-horizontal"
          title={t('calendar.chooseWhatGoesOn')}
          description={t('calendar.chooseWhatGoesOnDescription')}
          action={
            <Button variant="secondary" size="sm" onClick={onOpenSettings}>
              {t('calendar.openSettings')}
            </Button>
          }
        />
      )
    case 'everything-hidden':
      return (
        <CenteredMessage
          icon="eye-off"
          title={t('calendar.everythingHidden')}
          description={t('calendar.everythingHiddenDescription')}
          action={
            <Button variant="secondary" size="sm" iconLeft="eye" onClick={onShowAll}>
              {t('calendar.showAll')}
            </Button>
          }
        />
      )
    case 'read-failed':
      return (
        <CenteredMessage
          icon="circle-alert"
          title={t('calendar.couldntRead', { span: label })}
          description={syncDetailText(t, area.detail)}
          action={
            <Button variant="secondary" size="sm" iconLeft="refresh-cw" onClick={onReread}>
              {t('common.tryAgain')}
            </Button>
          }
        />
      )
    case 'empty-month':
      return (
        <CenteredMessage
          icon="calendar-days"
          title={t('calendar.nothingDated', { span: label })}
          description={t('calendar.nothingDatedDescription')}
          action={backToToday}
        />
      )
    case 'empty-agenda':
      return (
        <CenteredMessage
          icon="list"
          title={
            anchor === today
              ? t('calendar.agenda.nothingSoon', { count: agendaWeeks })
              : t('calendar.agenda.nothingIn', { span: label })
          }
          description={t('calendar.agenda.nothingDescription', { count: agendaWeeks })}
          action={backToToday}
        />
      )
    case 'agenda-pending':
      return null
    case 'agenda':
      return (
        <AgendaList
          days={area.days}
          start={anchor}
          today={today}
          typesByKey={typesByKey}
          spacesByKey={spacesByKey}
          selectedDate={selectedDate}
          onOpenEvent={onOpenEvent}
          onSelectDay={onSelectDay}
        />
      )
    case 'month':
      return (
        <MonthGrid
          cells={cells}
          events={area.events}
          typesByKey={typesByKey}
          today={today}
          showWeekNumbers={showWeekNumbers}
          weekStart={weekStart}
          selectedDate={selectedDate}
          focusedDay={focusedDay}
          onFocusDay={onFocusDay}
          onSelectDay={onSelectDay}
          onOpenEvent={onOpenEvent}
          drag={drag}
          onCreate={(date) => onCreate({ date, minute: null })}
        />
      )
    case 'time-grid':
      return (
        <TimeGrid
          days={days}
          events={area.events}
          typesByKey={typesByKey}
          today={today}
          nowMinute={nowMinute}
          weekStart={weekStart}
          selectedDate={selectedDate}
          onSelectDay={onSelectDay}
          onOpenEvent={onOpenEvent}
          drag={drag}
          onCreate={onCreate}
        />
      )
  }
}

function CenteredMessage(props: React.ComponentProps<typeof EmptyState>): React.JSX.Element {
  return (
    <div className="flex flex-1 items-center justify-center">
      <EmptyState {...props} />
    </div>
  )
}
