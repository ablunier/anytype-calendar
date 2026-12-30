import { Button, EmptyState } from '@renderer/components/ui'
import { AgendaList } from '@renderer/screens/calendar/agenda/AgendaList'
import type { CalendarDrag } from '@renderer/screens/calendar/drag/useCalendarDrag'
import { MonthGrid } from '@renderer/screens/calendar/month/MonthGrid'
import { TimeGrid } from '@renderer/screens/calendar/time-grid/TimeGrid'
import { syncDetailText } from '@renderer/sync/sync-text'
import type { CalendarEvent, CalendarSlot, CalendarSource, Space } from '@renderer/types'
import { useTranslation } from 'react-i18next'
import type { MainArea } from './main-area'

export interface CalendarMainProps {
  /** Worked out by `mainAreaFor`. */
  area: MainArea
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
  const backToToday = (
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
          title={t('calendar.couldntRead', { span: area.label })}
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
          title={t('calendar.nothingDated', { span: area.label })}
          description={t('calendar.nothingDatedDescription')}
          action={area.offersToday ? backToToday : undefined}
        />
      )
    case 'empty-agenda':
      return (
        <CenteredMessage
          icon="list"
          title={
            area.startsToday
              ? t('calendar.agenda.nothingSoon', { count: area.weeks })
              : t('calendar.agenda.nothingIn', { span: area.label })
          }
          description={t('calendar.agenda.nothingDescription', { count: area.weeks })}
          action={area.offersToday ? backToToday : undefined}
        />
      )
    case 'agenda-pending':
      return null
    case 'agenda':
      return (
        <AgendaList
          days={area.days}
          start={area.start}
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
          cells={area.cells}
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
          days={area.days}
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
