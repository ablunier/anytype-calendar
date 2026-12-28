import type { EventsSpan } from '@anytype-calendar/events/domain'
import { Toast } from '@renderer/components/ui'
import { buildAgenda } from '@renderer/lib/agenda'
import {
  buildMonthGrid,
  buildWeek,
  dayLabel,
  indexBy,
  monthLabel,
  rangeLabel,
  spacesByKeys,
} from '@renderer/lib/calendar'
import { createProblemText, editProblemText, readOnlyText } from '@renderer/lib/edit-text'
import {
  anchorOf,
  createRequestFor,
  moveRequestFor,
  resizeRequestFor,
  setDoneRequestFor,
  spanDays,
} from '@renderer/lib/events'
import { mainAreaFor } from '@renderer/lib/main-area'
import { isDetailHidden, latestDetail } from '@renderer/lib/open-detail'
import { allHidden, visibleEvents } from '@renderer/lib/visibility'
import type {
  CalendarEvent,
  CalendarSlot,
  CalendarSource,
  CalendarSubscription,
  CalendarView,
  Collection,
  DetailTarget,
  EditAccess,
  Space,
  SyncView,
} from '@renderer/types'
import type { EventsCreateRequest, EventsEditResult, EventsRescheduleRequest, EventsSetDoneRequest } from '@shared/ipc'
import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CalendarMain } from './CalendarMain'
import { CalendarSidebar } from './CalendarSidebar'
import { CalendarTopBar } from './CalendarTopBar'
import { CreateEventDialog } from './CreateEventDialog'
import { DateNavigator } from './DateNavigator'
import { DetailPanel } from './DetailPanel'
import { useCalendarDrag } from './useCalendarDrag'

/** The span on screen, and what has been read of it. */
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

export interface CalendarEditing {
  editAccess: EditAccess
  /** The types a new object can be created as. */
  creatableTypes: CalendarSource[]
  /** By space key, the collections a new object can be added to. */
  collectionsBySpace: Map<string, Collection[]>
  onReschedule: (request: EventsRescheduleRequest) => Promise<EventsEditResult>
  onCreate: (request: EventsCreateRequest) => Promise<EventsEditResult>
  onSetDone: (request: EventsSetDoneRequest) => Promise<EventsEditResult>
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

export interface CalendarUpdate {
  /** A newer release's version, while its notice has not been closed. */
  updateNotice: string | null
  onOpenRelease: () => void
  onDismissUpdate: () => void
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
 * Draws one span. Another span starts with no day selected, no panel and no create dialog;
 * the screen is not remounted for it, so the control that changed the span keeps focus.
 *
 * The subscribed calendars' events are drawn among Anytype's objects, in their colours, and are
 * never moved, ticked or created here: they belong to whoever publishes them.
 *
 * Where the session can write, objects are moved by dragging them, created by double-clicking
 * an empty day or hour, and ticked done from their panel — the agenda, a list with no slots,
 * leaves only the panel; an edit that fails says why in a
 * toast, since the object has already gone back to where it was. Where it cannot, dragging is
 * off and a double-click says why.
 */
export function CalendarScreen({
  reading: { span, events: loadedEvents, status, onReread },
  contents: { types, spaces, trackedSpaceKeys, sources, feeds, tracksAnything },
  visibility: {
    hiddenSources,
    sidebarCollapsed,
    collapsedSpaces,
    onSetSourcesShown,
    onToggleSidebar,
    onToggleSpaceCollapsed,
  },
  clock: { today, nowMinute },
  appearance: { theme, showWeekNumbers, weekStart, onToggleTheme },
  editing: { editAccess, creatableTypes, collectionsBySpace, onReschedule, onCreate, onSetDone },
  navigation: { onSelectDate, onView, onPrev, onNext, onToday },
  update,
  onOpenSettings,
  onAddCalendar,
}: CalendarScreenProps): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const typesByKey = useMemo(() => indexBy(types), [types])
  const spacesByKey = useMemo(() => indexBy(spaces), [spaces])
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

  const [openDetail, setDetail] = useState<DetailTarget | null>(null)
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const firstFocusedDay = (): number => cells.find((cell) => !cell.outside && cell.date === today)?.day ?? 1
  const [focusedDay, setFocusedDay] = useState(firstFocusedDay)
  const [creating, setCreating] = useState<CalendarSlot | null>(null)

  /* Both adjusted during render rather than in an effect, so no frame draws the old span's
   * selection on the new one. The open event is kept as last seen, so its panel still shows an
   * edit that took it out of the span: that is drawn while the write is in flight, and the span
   * read after it no longer holds the object. The toast is kept across spans: it reports an
   * edit, wherever the calendar has moved since. */
  const spanKey = `${span.kind}-${anchor}`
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

  // Only not drawn, rather than closed: showing the source again brings the panel back.
  const detail = isDetailHidden(latest, loadedEvents, events) ? null : latest

  const openEvent = (event: CalendarEvent, date?: string): void => {
    if (date !== undefined) setSelectedDate(date)
    setDetail({ kind: 'event', event })
  }

  const selectDate = (date: string): void => {
    setSelectedDate(date)
    setDetail({ kind: 'day', date })
  }

  const [toast, setToast] = useState<{ id: number; message: string } | null>(null)
  const readOnly = readOnlyText(t, editAccess)
  const canEdit = readOnly === null

  const say = (message: string): void => setToast((last) => ({ id: (last?.id ?? 0) + 1, message }))
  const dismissToast = useCallback(() => setToast(null), [])

  /** Resolves whether the edit landed, having said what went wrong; `problemText` is null when nothing did. */
  const edit = async (
    request: Promise<EventsEditResult>,
    problemText = (result: EventsEditResult) => editProblemText(t, result),
  ): Promise<boolean> => {
    let result: EventsEditResult
    try {
      result = await request
    } catch {
      result = { ok: false, failure: 'unreachable' }
    }
    const problem = problemText(result)
    if (problem !== null) say(problem)
    return result.ok
  }

  const moveEvent = (event: CalendarEvent, slot: CalendarSlot): void => {
    void edit(onReschedule(moveRequestFor(event, slot)))
  }
  const resizeEvent = (event: CalendarEvent, slot: CalendarSlot): void => {
    void edit(onReschedule(resizeRequestFor(event, slot)))
  }
  /* Held here rather than by a grid: a drag that lands on a grid need not start in it. */
  const drag = useCalendarDrag({ onMove: moveEvent, onResize: resizeEvent })
  const askToCreate = (slot: CalendarSlot): void => {
    if (readOnly !== null) say(readOnly)
    else if (creatable.length === 0) {
      say(t(creatableTypes.length === 0 ? 'calendar.edit.noTypes' : 'calendar.edit.typesHidden'))
    } else setCreating(slot)
  }

  const area = mainAreaFor({
    view: span.kind,
    tracksAnything,
    everythingHidden: allHidden(toggleable, hiddenSources),
    status,
    events,
    agenda,
    canCreate: canEdit && creatable.length > 0,
  })
  const showAll = (): void =>
    onSetSourcesShown(
      toggleable.map(({ key }) => key),
      true,
    )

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
            selectedDate={selectedDate}
            focusedDay={focusedDay}
            onFocusDay={setFocusedDay}
            onSelectDate={selectDate}
            onOpenEvent={openEvent}
            drag={canEdit ? drag : null}
            onCreate={askToCreate}
            onOpenSettings={onOpenSettings}
            onShowAll={showAll}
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
            readOnlyReason={readOnly}
            picker={{ today, weekStart, showWeekNumbers }}
            shownDays={shown}
            onClose={() => setDetail(null)}
            onOpenEvent={openEvent}
            onSetDone={(event, done) => void edit(onSetDone(setDoneRequestFor(event, done)))}
            onReschedule={(request) => void edit(onReschedule(request))}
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
          onClose={() => setCreating((open) => (open === creating ? null : open))}
          onCreate={(type, name, slot, collectionId) =>
            edit(onCreate(createRequestFor(type, name, slot, collectionId)), (result) =>
              createProblemText(t, name, result),
            )
          }
        />
      ) : null}

      {toast ? <Toast key={toast.id} message={toast.message} onDismiss={dismissToast} /> : null}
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
