import type { EventsSpan } from '@anytype-calendar/events/domain'
import { Toast } from '@renderer/components/ui'
import { buildMonthGrid, buildWeek, dayLabel, monthLabel, rangeLabel } from '@renderer/dates/dates'
import { buildAgenda } from '@renderer/screens/calendar/agenda/agenda'
import { CreateEventDialog } from '@renderer/screens/calendar/create/CreateEventDialog'
import { useCalendarDrag } from '@renderer/screens/calendar/drag/useCalendarDrag'
import { DetailPanel } from '@renderer/screens/calendar/panel/DetailPanel'
import { CalendarSidebar } from '@renderer/screens/calendar/sidebar/CalendarSidebar'
import { anchorOf, spanDays } from '@renderer/snapshots/events'
import { spacesByKeys } from '@renderer/source/source-settings'
import type {
  CalendarEvent,
  CalendarSlot,
  CalendarSource,
  CalendarSubscription,
  CalendarView,
  Collection,
  Space,
  SyncView,
} from '@renderer/types'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { CalendarMain } from './CalendarMain'
import { CalendarTopBar, type CalendarUpdate } from './CalendarTopBar'
import { DateNavigator } from './DateNavigator'
import { mainAreaFor } from './main-area'
import { type CalendarEditRequests, useCalendarEdits } from './useCalendarEdits'
import { useCalendarSelection } from './useCalendarSelection'
import { allHidden, visibleEvents } from './visibility'

export interface CalendarReading {
  /** What is on screen, which main holds: a month, a week, a day or an agenda. */
  span: EventsSpan
  /** Null until the span has been read. */
  events: CalendarEvent[] | null
  /** How the latest read of the span went. */
  status: SyncView
  onReread: () => void
}

/** What the user chose to have on the calendar. */
export interface CalendarContents {
  /** Placed by the dates the selection saved for them. */
  types: CalendarSource[]
  spaces: Space[]
  trackedSpaceKeys: string[]
  /** The chosen types and queries of the tracked spaces: what the sidebar can hide. */
  sources: CalendarSource[]
  /** The subscribed calendars, which the sidebar can hide too. Their events are read-only. */
  feeds: CalendarSubscription[]
  /**
   * False when no chosen type sits in a chosen space and no calendar is subscribed to, so no
   * span can hold anything.
   */
  tracksAnything: boolean
}

/** What the sidebar hides and folds, itself included. */
export interface CalendarVisibilityControls {
  /** Keys of the sources not drawn. They are read all the same. */
  hiddenSources: ReadonlySet<string>
  sidebarCollapsed: boolean
  collapsedSpaces: ReadonlySet<string>
  onSetSourcesShown: (keys: string[], shown: boolean) => void
  /** Unlike `onSetSourcesShown`, also reaches sources that have not been read yet. */
  onShowAllSources: () => void
  onToggleSidebar: () => void
  onToggleSpaceCollapsed: (spaceKey: string) => void
}

export interface CalendarClock {
  /** `YYYY-MM-DD`. */
  today: string
  /** Minutes from midnight, for the line marking the current time. */
  nowMinute: number
}

export interface CalendarAppearance {
  theme: 'light' | 'dark'
  showWeekNumbers: boolean
  weekStart: number
  onToggleTheme: () => void
}

export interface CalendarEditing extends CalendarEditRequests {
  /** The types a new object can be created as. */
  creatableTypes: CalendarSource[]
  /** By space key, the collections a new object can be added to. */
  collectionsBySpace: Map<string, Collection[]>
}

/** Each asks for another span. */
export interface CalendarNavigation {
  /** `date` is `YYYY-MM-DD`. */
  onSelectDate: (date: string) => void
  onView: (view: CalendarView) => void
  onPrev: () => void
  onNext: () => void
  onToday: () => void
}

export interface CalendarScreenProps {
  reading: CalendarReading
  contents: CalendarContents
  visibility: CalendarVisibilityControls
  clock: CalendarClock
  appearance: CalendarAppearance
  editing: CalendarEditing
  navigation: CalendarNavigation
  update: CalendarUpdate
  onOpenSettings: () => void
  /** Opens Settings at the subscribed calendars, to add one. */
  onAddCalendar: () => void
}

/**
 * Draws one span. It is not remounted for another, so the control that changed the span keeps focus.
 *
 * The subscribed calendars' events are drawn among Anytype's objects, in their colours, and are
 * never moved, ticked or created here: they belong to whoever publishes them.
 *
 * Where the session can write, objects are moved by dragging them, created by double-clicking
 * an empty day or hour, and ticked done from their panel — the agenda, a list with no slots,
 * leaves only the panel. Where it cannot, dragging is off and a double-click says why.
 */
export function CalendarScreen({
  reading: { span, events: loadedEvents, status, onReread },
  contents: { types, spaces, trackedSpaceKeys, sources, feeds, tracksAnything },
  visibility: {
    hiddenSources,
    sidebarCollapsed,
    collapsedSpaces,
    onSetSourcesShown,
    onShowAllSources,
    onToggleSidebar,
    onToggleSpaceCollapsed,
  },
  clock: { today, nowMinute },
  appearance: { theme, showWeekNumbers, weekStart, onToggleTheme },
  editing: { creatableTypes, collectionsBySpace, ...editRequests },
  navigation: { onSelectDate, onView, onPrev, onNext, onToday },
  update,
  onOpenSettings,
  onAddCalendar,
}: CalendarScreenProps): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const typesByKey = useMemo(() => new Map(types.map((type) => [type.key, type])), [types])
  const spacesByKey = useMemo(() => new Map(spaces.map((space) => [space.key, space])), [spaces])
  const anchor = anchorOf(span)
  const events = useMemo(
    () => (loadedEvents === null ? null : visibleEvents(loadedEvents, hiddenSources)),
    [loadedEvents, hiddenSources],
  )
  const creatable = useMemo(
    () => creatableTypes.filter(({ key }) => !hiddenSources.has(key)),
    [creatableTypes, hiddenSources],
  )
  const toggleable = useMemo(() => [...sources, ...feeds], [sources, feeds])

  const cells = useMemo(
    () => (span.kind === 'month' ? buildMonthGrid(span.year, span.month, weekStart) : []),
    [span, weekStart],
  )
  const days = useMemo(
    () =>
      span.kind === 'week'
        ? buildWeek(anchor, weekStart)
        : span.kind === 'day'
          ? [{ date: anchor, outside: false }]
          : [],
    [span.kind, anchor, weekStart],
  )

  const agenda = useMemo(
    () => (span.kind === 'agenda' && events !== null ? buildAgenda(events, span, today, nowMinute) : null),
    [span, events, today, nowMinute],
  )

  const trackedSpaces = spacesByKeys(spaces, trackedSpaceKeys)
  const shown = spanDays(span)
  const agendaWeeks = span.kind === 'agenda' ? span.days / 7 : 0
  const label = labelFor(span, days, shown, i18n.language)

  const selection = useCalendarSelection({ span, today, loadedEvents, events })
  const { detail, creating } = selection
  const edits = useCalendarEdits(editRequests)
  const canEdit = edits.readOnlyReason === null

  /* Held here rather than by a grid: a drag that lands on a grid need not start in it. */
  const drag = useCalendarDrag({ onMove: edits.move, onResize: edits.resize })
  const noCreateReason =
    edits.readOnlyReason ??
    (creatable.length > 0
      ? null
      : t(creatableTypes.length === 0 ? 'calendar.edit.noTypes' : 'calendar.edit.typesHidden'))
  const askToCreate = (slot: CalendarSlot): void => {
    if (noCreateReason !== null) edits.say(noCreateReason)
    else selection.openCreate(slot)
  }

  const area = mainAreaFor({
    view: span.kind,
    tracksAnything,
    everythingHidden: allHidden(toggleable, hiddenSources),
    status,
    events,
    agenda,
    canCreate: noCreateReason === null,
  })

  return (
    <div className="flex h-full flex-col bg-surface-page">
      <CalendarTopBar
        sync={status}
        theme={theme}
        onToggleTheme={onToggleTheme}
        onOpenSettings={onOpenSettings}
        onReread={onReread}
        {...update}
      />

      <DateNavigator
        title={label}
        view={span.kind}
        agendaWeeks={agendaWeeks}
        onView={onView}
        onPrev={onPrev}
        onNext={onNext}
        onToday={onToday}
      />

      <div className="flex min-h-0 flex-1">
        <CalendarSidebar
          collapsed={sidebarCollapsed}
          span={span}
          today={today}
          weekStart={weekStart}
          showWeekNumbers={showWeekNumbers}
          spaces={trackedSpaces}
          sources={sources}
          feeds={feeds}
          hidden={hiddenSources}
          onSelectDate={onSelectDate}
          onSetShown={onSetSourcesShown}
          collapsedSpaces={collapsedSpaces}
          onToggleSpaceCollapsed={onToggleSpaceCollapsed}
          onToggleCollapsed={onToggleSidebar}
          onAddCalendar={onAddCalendar}
        />
        <main className="flex min-w-0 flex-1 flex-col">
          <CalendarMain
            area={area}
            span={span}
            label={label}
            agendaWeeks={agendaWeeks}
            cells={cells}
            days={days}
            typesByKey={typesByKey}
            spacesByKey={spacesByKey}
            today={today}
            nowMinute={nowMinute}
            showWeekNumbers={showWeekNumbers}
            weekStart={weekStart}
            selectedDate={selection.selectedDate}
            focusedDay={selection.focusedDay}
            onFocusDay={selection.focusDay}
            onSelectDay={selection.selectDate}
            onOpenEvent={selection.openEvent}
            drag={canEdit ? drag : null}
            onCreate={askToCreate}
            onOpenSettings={onOpenSettings}
            onShowAll={onShowAllSources}
            onReread={onReread}
            onToday={onToday}
          />
        </main>

        {detail ? (
          <DetailPanel
            detail={detail}
            events={events ?? []}
            typesByKey={typesByKey}
            spacesByKey={spacesByKey}
            readOnlyReason={edits.readOnlyReason}
            picker={{ today, weekStart, showWeekNumbers }}
            shownDays={shown}
            onClose={selection.closeDetail}
            onOpenEvent={selection.openEvent}
            onSetDone={edits.setDone}
            onReschedule={edits.reschedule}
            onGoToDate={onSelectDate}
          />
        ) : null}
      </div>

      {creating ? (
        <CreateEventDialog
          slot={creating}
          types={creatable}
          spacesByKey={spacesByKey}
          collectionsBySpace={collectionsBySpace}
          // A create cancelled while pending still calls this: it may close only its own dialog, not a later one.
          onClose={() => selection.closeCreate(creating)}
          onCreate={edits.create}
        />
      ) : null}

      {edits.toast ? <Toast key={edits.toast.id} message={edits.toast.message} onDismiss={edits.dismissToast} /> : null}
    </div>
  )
}

function labelFor(
  span: EventsSpan,
  days: { date: string }[],
  shown: { first: string; last: string },
  locale: string,
): string {
  if (span.kind === 'month') return monthLabel(span.year, span.month, locale)
  if (span.kind === 'day') return dayLabel(days[0]?.date ?? '', locale)
  if (span.kind === 'agenda') return rangeLabel(shown.first, shown.last, locale)
  return rangeLabel(days[0]?.date ?? '', days[days.length - 1]?.date ?? '', locale)
}
