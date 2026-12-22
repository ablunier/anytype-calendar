import type { EventsSpan } from '@anytype-calendar/events/domain'
import { EMPTY_SCHEMA_SELECTION } from '@anytype-calendar/schema/domain'
import { useMemo, useState } from 'react'
import { RecoveryScreen } from './components/app/RecoveryScreen'
import { TimeFormatContext } from './hooks/TimeFormatContext'
import { useAgendaDays } from './hooks/useAgendaDays'
import { useCalendarView } from './hooks/useCalendarView'
import { useCalendarVisibility } from './hooks/useCalendarVisibility'
import { useEvents } from './hooks/useEvents'
import { useFeeds } from './hooks/useFeeds'
import { useLocale } from './hooks/useLocale'
import { useNow } from './hooks/useNow'
import { useSchemaSelection } from './hooks/useSchemaSelection'
import { useSchemaSync } from './hooks/useSchemaSync'
import { useSession } from './hooks/useSession'
import { useTheme } from './hooks/useTheme'
import { useTimeFormat } from './hooks/useTimeFormat'
import { useUpdate } from './hooks/useUpdate'
import { useWeekNumbers } from './hooks/useWeekNumbers'
import { useWeekStart } from './hooks/useWeekStart'
import { withDates } from './lib/calendar'
import { eventsFor, localDate, shiftSpan, shownSpanFor, spanFor, spanStatusFor, switchDateFor } from './lib/events'
import { feedEventsFor, feedsFor, mergedEvents } from './lib/feeds'
import {
  collectionsBySpaceFor,
  creatableTypesFor,
  hasNotGrantedSpaces,
  isOnboarded,
  schemaSelectionFor,
  selectionFor,
  spacesFor,
  syncViewFor,
  tracksAnyType,
  typesFor,
} from './lib/schema'
import { apiAccessFor, apiKeyFor, authViewFor, editAccessFor } from './lib/session'
import { prunedHidden, sourcesOnCalendar, withVisibility } from './lib/visibility'
import { AuthScreen } from './screens/auth/AuthScreen'
import { CalendarScreen } from './screens/calendar/CalendarScreen'
import { ConfigScreen } from './screens/config/ConfigScreen'
import { OnboardingScreen } from './screens/onboarding/OnboardingScreen'
import type { AuthView, CalendarView, ConnectedScreen } from './types'

/** Often enough for "synced 3 min ago" to stay true, and for today to move soon after midnight. */
const SYNC_AGE_TICK_MS = 30_000

export function reloadWindow(): void {
  window.location.reload()
}

/**
 * The renderer's root: the screen switcher and the theme.
 *
 * Until the session is connected, what is on screen is derived from the auth session main
 * pushes, and every auth button is an intent sent back over IPC. Once connected, moving
 * between the remaining screens is local state by design — four screens and no URLs, so a
 * router would only add indirection — with one rule derived from main instead: until a
 * selection has been saved, every screen past the success card is onboarding. So a key
 * restored at launch still gets onboarding if it was never finished, and saving is what
 * lets the calendar through. The month on screen is main's too: the arrows ask main for
 * another month, and the grid follows what it pushes back. Everything below here takes what
 * it draws through props.
 */
function App(): React.JSX.Element | null {
  const [theme, toggleTheme] = useTheme()
  const [, language, setLanguage] = useLocale()
  const [showWeekNumbers, setShowWeekNumbers] = useWeekNumbers()
  const [weekStart, setWeekStart] = useWeekStart()
  const [timeFormat, setTimeFormat] = useTimeFormat()
  const [calendarView, setCalendarView] = useCalendarView()
  const [agendaDays, setAgendaDays] = useAgendaDays()
  const [visibility, updateVisibility] = useCalendarVisibility()
  const hiddenSources = useMemo(() => new Set(visibility.hidden), [visibility.hidden])
  const collapsedSpaces = useMemo(() => new Set(visibility.collapsedSpaces), [visibility.collapsedSpaces])
  const sessionRead = useSession()
  const schemaRead = useSchemaSync()
  const selectionRead = useSchemaSelection()
  const eventsRead = useEvents()
  const feedsRead = useFeeds()
  const { value: session } = sessionRead
  const { value: schema } = schemaRead
  const { value: selection } = selectionRead
  const { value: events } = eventsRead
  const { value: feeds } = feedsRead
  const update = useUpdate()
  const now = useNow(SYNC_AGE_TICK_MS)
  const [screen, setScreen] = useState<ConnectedScreen>('success')
  // Whether Settings was opened to add a calendar, so it opens at that form.
  const [addingFeed, setAddingFeed] = useState(false)

  /* Entering the connected phase picks the first screen. A window that has drawn any other
   * phase watched the sign-in, so it shows the success card; one whose very first snapshot
   * is already connected — a key restored at launch, a reloaded window — goes straight to
   * the calendar. Only the first snapshot counts, never which phase came just before:
   * pushes can land together and be rendered as one, so `verifying` may never be drawn.
   * Adjusted during render rather than in an effect, so no frame of the stale screen is
   * ever drawn. */
  const [phase, setPhase] = useState(session?.phase)
  if (session?.phase !== phase) {
    setPhase(session?.phase)
    if (session?.phase === 'connected') setScreen(phase === undefined ? 'calendar' : 'success')
  }

  if (!session || !schema || !selection || !events || !feeds) {
    // Blank only for the moment before main answers; a rejected first read would leave it blank for good.
    const failed = [sessionRead, schemaRead, selectionRead, eventsRead, feedsRead].some(
      (read) => read.value === undefined && read.failed,
    )
    return failed ? <RecoveryScreen onReload={reloadWindow} /> : null
  }

  const authView: AuthView | null = authViewFor(session) ?? (screen === 'success' ? { stage: 'success' } : null)
  const apiKey = apiKeyFor(session)

  if (authView) {
    return (
      <AuthScreen
        view={authView}
        spaces={spacesFor(schema)}
        sync={syncViewFor(schema, now)}
        onStart={() => void window.api.auth.start()}
        onEnterKey={() => void window.api.auth.enterKey()}
        onSubmitCode={(code) => void window.api.auth.submitCode(code)}
        onSubmitApiKey={(apiKey) => void window.api.auth.submitApiKey(apiKey)}
        onStepBack={() => void window.api.auth.stepBack()}
        onRetrySync={() => void window.api.schema.sync()}
        onContinue={() => setScreen('onboarding')}
      />
    )
  }

  if (screen === 'onboarding' || !isOnboarded(selection)) {
    const types = typesFor(schema)
    // A failed save rejects and leaves the user here, Selection intact, to try again.
    const save = async (next = EMPTY_SCHEMA_SELECTION): Promise<void> => {
      await window.api.schemaSelection.save(next)
      setScreen('calendar')
    }
    return (
      <OnboardingScreen
        spaces={spacesFor(schema)}
        types={types}
        sync={syncViewFor(schema, now)}
        hasNotGrantedSpaces={hasNotGrantedSpaces(schema)}
        initial={selectionFor(selection, types)}
        onRetrySync={() => void window.api.schema.sync()}
        onContinue={(selected) => void save(schemaSelectionFor(schema, selected, selection))}
        // Skipping on first run saves an empty selection; later, it keeps what was saved.
        onSkip={() => (isOnboarded(selection) ? setScreen('calendar') : void save())}
      />
    )
  }

  if (screen === 'config' && apiKey) {
    const types = typesFor(schema)
    return (
      <ConfigScreen
        spaces={spacesFor(schema)}
        types={types}
        sync={syncViewFor(schema, now)}
        hasNotGrantedSpaces={hasNotGrantedSpaces(schema)}
        initial={selectionFor(selection, types)}
        apiKey={apiKey}
        access={apiAccessFor(session)}
        language={language}
        onLanguage={setLanguage}
        showWeekNumbers={showWeekNumbers}
        onShowWeekNumbers={setShowWeekNumbers}
        weekStart={weekStart}
        onWeekStart={setWeekStart}
        timeFormat={timeFormat}
        onTimeFormat={setTimeFormat}
        calendarView={calendarView}
        onCalendarView={setCalendarView}
        agendaDays={agendaDays}
        onAgendaDays={setAgendaDays}
        onBack={() => setScreen('calendar')}
        onReread={() => void window.api.schema.sync()}
        onSave={(selected) => window.api.schemaSelection.save(schemaSelectionFor(schema, selected, selection))}
        onCopyKey={() => window.api.auth.copyKey()}
        onSignOut={() => void window.api.auth.signOut()}
        appVersion={update?.current ?? null}
        updateAvailable={update?.available ?? null}
        onOpenRelease={() => void window.api.update.openRelease()}
        feeds={feedsFor(feeds, now)}
        feedActions={{
          onAdd: (url, name, colour) => window.api.feeds.add({ url, name, colour }),
          onEdit: (request) => window.api.feeds.edit(request),
          onRemove: (id) => window.api.feeds.remove(id),
          onReorder: (ids) => window.api.feeds.reorder(ids),
          onRefresh: () => void window.api.feeds.refresh(),
        }}
        focusAddFeed={addingFeed}
      />
    )
  }

  const span = shownSpanFor(events, calendarView, now, agendaDays)
  const showSpan = (next: EventsSpan): void => {
    void window.api.events.showSpan(next)
  }
  /* Switching view saves the choice and asks for the new span in one go: the preference is
   * what the next launch opens on, the span is what this window draws. */
  const showView = (view: CalendarView): void => {
    setCalendarView(view)
    showSpan(spanFor(view, switchDateFor(span, localDate(now)), weekStart, agendaDays))
  }
  const types = typesFor(schema)
  const selected = selectionFor(selection, types)
  const typesOnCalendar = withDates(types, selected.dates)
  const today = localDate(now)
  const sources = sourcesOnCalendar(typesOnCalendar, selected)
  const subscriptions = feedsFor(feeds, now)
  /* Only keys of sources the calendar still holds are saved, so what the selection dropped,
   * or a subscription removed, since stops being remembered. */
  const setSourcesShown = (keys: string[], shown: boolean): void =>
    updateVisibility(({ hidden, ...rest }) => ({
      ...rest,
      hidden: prunedHidden(
        withVisibility(new Set(hidden), keys, shown),
        [...sources, ...subscriptions].map(({ key }) => key),
      ),
    }))
  /* The feeds never wait on Anytype: they are drawn while its read of the span is running, and
   * only a read that failed with nothing to show hides them behind its error. */
  const status = spanStatusFor(events, span, now)
  const anytypeEvents = eventsFor(events, span)
  const feedEvents = feedEventsFor(feeds)
  const calendarEvents =
    anytypeEvents !== null
      ? mergedEvents(anytypeEvents, feedEvents)
      : status.state !== 'error' && feedEvents.length > 0
        ? feedEvents
        : null
  const toggleSpaceCollapsed = (spaceKey: string): void =>
    updateVisibility((current) => ({
      ...current,
      collapsedSpaces: current.collapsedSpaces.includes(spaceKey)
        ? current.collapsedSpaces.filter((key) => key !== spaceKey)
        : [...current.collapsedSpaces, spaceKey],
    }))
  return (
    <TimeFormatContext value={timeFormat}>
      <CalendarScreen
        span={span}
        events={calendarEvents}
        status={status}
        types={typesOnCalendar}
        spaces={spacesFor(schema)}
        trackedSpaceKeys={selected.spaceKeys}
        sources={sources}
        feeds={subscriptions}
        hiddenSources={hiddenSources}
        sidebarCollapsed={visibility.collapsed}
        collapsedSpaces={collapsedSpaces}
        tracksAnything={tracksAnyType(selection) || subscriptions.length > 0}
        today={today}
        nowMinute={minutesOf(now)}
        theme={theme}
        showWeekNumbers={showWeekNumbers}
        weekStart={weekStart}
        editAccess={editAccessFor(session)}
        creatableTypes={creatableTypesFor(typesOnCalendar, selected)}
        collectionsBySpace={collectionsBySpaceFor(schema)}
        onReschedule={(request) => window.api.events.reschedule(request)}
        onCreate={(request) => window.api.events.create(request)}
        onSetDone={(request) => window.api.events.setDone(request)}
        onSetSourcesShown={setSourcesShown}
        onToggleSpaceCollapsed={toggleSpaceCollapsed}
        onToggleSidebar={() => updateVisibility((current) => ({ ...current, collapsed: !current.collapsed }))}
        onSelectDate={(date) => showSpan(spanFor(span.kind, date, weekStart, agendaDays))}
        onToggleTheme={toggleTheme}
        onOpenSettings={() => {
          setAddingFeed(false)
          setScreen('config')
        }}
        onAddCalendar={() => {
          setAddingFeed(true)
          setScreen('config')
        }}
        onView={showView}
        onPrev={() => showSpan(shiftSpan(span, -1))}
        onNext={() => showSpan(shiftSpan(span, 1))}
        onToday={() => showSpan(spanFor(span.kind, localDate(Date.now()), weekStart, agendaDays))}
        onReread={() => {
          void window.api.schema.sync()
          void window.api.feeds.refresh()
          showSpan(span)
        }}
        updateNotice={update && !update.dismissed ? update.available : null}
        onOpenRelease={() => void window.api.update.openRelease()}
        onDismissUpdate={() => void window.api.update.dismiss()}
      />
    </TimeFormatContext>
  )
}

/** Minutes from local midnight. `instant` is epoch milliseconds. */
function minutesOf(instant: number): number {
  const date = new Date(instant)
  return date.getHours() * 60 + date.getMinutes()
}

export default App
