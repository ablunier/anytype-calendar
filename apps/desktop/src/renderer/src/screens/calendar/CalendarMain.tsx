import type { EventsSpan } from '@anytype-calendar/events/domain'
import { Button, EmptyState } from '@renderer/components/ui'
import { anchorOf, spanCovers } from '@renderer/lib/events'
import type { MainArea } from '@renderer/lib/main-area'
import { syncDetailText } from '@renderer/lib/sync-text'
import type { CalendarEvent, CalendarSlot, CalendarSource, DayColumn, MonthCell, Space } from '@renderer/types'
import { useTranslation } from 'react-i18next'
import { AgendaList } from './AgendaList'
import { MonthGrid } from './MonthGrid'
import { TimeGrid } from './TimeGrid'
import type { CalendarDrag } from './useCalendarDrag'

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
  onSelectDate: (date: string) => void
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

/** The calendar's main area: the view of the span on screen, or the message that stands in for it. */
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
  onSelectDate,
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

  const selectDay = (day: number): void => {
    const cell = cells.find((candidate) => !candidate.outside && candidate.day === day)
    if (cell) onSelectDate(cell.date)
  }

  switch (area.kind) {
    case 'nothing-chosen':
      return (
        <Centered>
          <EmptyState
            icon="sliders-horizontal"
            title={t('calendar.chooseWhatGoesOn')}
            description={t('calendar.chooseWhatGoesOnDescription')}
            action={
              <Button variant="secondary" size="sm" onClick={onOpenSettings}>
                {t('calendar.openSettings')}
              </Button>
            }
          />
        </Centered>
      )
    case 'everything-hidden':
      return (
        <Centered>
          <EmptyState
            icon="eye-off"
            title={t('calendar.everythingHidden')}
            description={t('calendar.everythingHiddenDescription')}
            action={
              <Button variant="secondary" size="sm" iconLeft="eye" onClick={onShowAll}>
                {t('calendar.showAll')}
              </Button>
            }
          />
        </Centered>
      )
    case 'read-failed':
      return (
        <Centered>
          <EmptyState
            icon="circle-alert"
            title={t('calendar.couldntRead', { span: label })}
            description={syncDetailText(t, area.detail)}
            action={
              <Button variant="secondary" size="sm" iconLeft="refresh-cw" onClick={onReread}>
                {t('common.tryAgain')}
              </Button>
            }
          />
        </Centered>
      )
    case 'empty-month':
      return (
        <Centered>
          <EmptyState
            icon="calendar-days"
            title={t('calendar.nothingDated', { span: label })}
            description={t('calendar.nothingDatedDescription')}
            action={backToToday}
          />
        </Centered>
      )
    case 'empty-agenda':
      return (
        <Centered>
          <EmptyState
            icon="list"
            title={
              anchor === today
                ? t('calendar.agenda.nothingSoon', { count: agendaWeeks })
                : t('calendar.agenda.nothingIn', { span: label })
            }
            description={t('calendar.agenda.nothingDescription', { count: agendaWeeks })}
            action={backToToday}
          />
        </Centered>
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
          onSelectDay={onSelectDate}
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
          onSelectDay={selectDay}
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
          onSelectDay={onSelectDate}
          onOpenEvent={onOpenEvent}
          drag={drag}
          onCreate={onCreate}
        />
      )
  }
}

function Centered({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <div className="flex flex-1 items-center justify-center">{children}</div>
}
