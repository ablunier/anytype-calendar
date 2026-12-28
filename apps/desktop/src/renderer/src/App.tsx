import type { EventsSpan } from '@anytype-calendar/events/domain'
import { EMPTY_SCHEMA_SELECTION } from '@anytype-calendar/schema/domain'
import { minutesOf } from '@renderer/lib/calendar'
import { useMemo, useState } from 'react'
import { RecoveryScreen } from './components/app/RecoveryScreen'
import { useAgendaDays } from './hooks/useAgendaDays'
import { useCalendarView } from './hooks/useCalendarView'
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
import { localDate, localTime, shiftSpan, spanFor, switchDateFor } from './lib/events'
import { feedsFor } from './lib/feeds'
import { reloadWindow } from './lib/reload-window'
import {
  hasNotGrantedSpaces,
  isOnboarded,
  schemaSelectionFor,
  selectedSourceKeys,
  selectionFor,
  spacesFor,
  syncViewFor,
  typesFor,
} from './lib/schema'
import { apiAccessFor, apiKeyFor, authViewFor, editAccessFor } from './lib/session'
import { AuthScreen } from './screens/auth/AuthScreen'
import { CalendarScreen } from './screens/calendar/CalendarScreen'
import { prunedHidden, withVisibility } from './screens/calendar/sidebar/visibility'
import { TimeFormatContext } from './screens/calendar/TimeFormatContext'
import { useCalendarData } from './screens/calendar/useCalendarData'
import { useCalendarVisibility } from './screens/calendar/useCalendarVisibility'
import { useEvents } from './screens/calendar/useEvents'
import { ConfigScreen } from './screens/config/ConfigScreen'
import { OnboardingScreen } from './screens/onboarding/OnboardingScreen'
import type { AuthView, CalendarView, ConnectedScreen } from './types'

/** Often enough for "synced 3 min ago" to stay true, and for today to move soon after midnight. */
const SYNC_AGE_TICK_MS = 30_000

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
  const today = localDate(now)
  // Nothing on the calendar is drawn, so nothing of it is derived, until the session is connected.
  const calendarReads = session?.phase === 'connected' ? { schema, selection, events, feeds } : {}
  const calendar = useCalendarData(calendarReads, calendarView, agendaDays, now)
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
    const failed = [sessionRead, schemaRead, selectionRead, eventsRead, feedsRead].some((read) => read.failed)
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
        onContinue={(selected) => save(schemaSelectionFor(schema, selected, selection))}
        // Skipping on first run saves an empty selection; later, it keeps what was saved.
        onSkip={async () => (isOnboarded(selection) ? setScreen('calendar') : save())}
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

  if (!calendar) return null
  const { span, status, types: typesOnCalendar, selected, sources } = calendar
  const showSpan = (next: EventsSpan): void => {
    void window.api.events.showSpan(next)
  }
  /* Switching view saves the choice and asks for the new span in one go: the preference is
   * what the next launch opens on, the span is what this window draws. */
  const showView = (view: CalendarView): void => {
    setCalendarView(view)
    showSpan(spanFor(view, switchDateFor(span, localDate(now)), weekStart, agendaDays))
  }
  const subscriptions = feedsFor(feeds, now)
  /* Pruned against the saved Selection, not the synced sources: before a sync has been read
   * there are none, and every Hidden key would be forgotten. */
  const setSourcesShown = (keys: string[], shown: boolean): void =>
    updateVisibility(({ hidden, ...rest }) => ({
      ...rest,
      hidden: prunedHidden(withVisibility(new Set(hidden), keys, shown), [
        ...selectedSourceKeys(selection),
        ...subscriptions.map(({ key }) => key),
      ]),
    }))
  const showAllSources = (): void => updateVisibility((current) => ({ ...current, hidden: [] }))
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
        reading={{
          span,
          events: calendar.events,
          status,
          onReread: () => {
            void window.api.schema.sync()
            void window.api.feeds.refresh()
            showSpan(span)
          },
        }}
        contents={{
          types: typesOnCalendar,
          spaces: calendar.spaces,
          trackedSpaceKeys: selected.spaceKeys,
          sources,
          feeds: subscriptions,
          tracksAnything: calendar.tracksAnyType || subscriptions.length > 0,
        }}
        visibility={{
          hiddenSources,
          sidebarCollapsed: visibility.collapsed,
          collapsedSpaces,
          onSetSourcesShown: setSourcesShown,
          onShowAllSources: showAllSources,
          onToggleSidebar: () => updateVisibility((current) => ({ ...current, collapsed: !current.collapsed })),
          onToggleSpaceCollapsed: toggleSpaceCollapsed,
        }}
        clock={{ today, nowMinute: minutesOf(localTime(now)) }}
        appearance={{ theme, showWeekNumbers, weekStart, onToggleTheme: toggleTheme }}
        editing={{
          editAccess: editAccessFor(session),
          creatableTypes: calendar.creatableTypes,
          collectionsBySpace: calendar.collectionsBySpace,
          onReschedule: (request) => window.api.events.reschedule(request),
          onCreate: (request) => window.api.events.create(request),
          onSetDone: (request) => window.api.events.setDone(request),
        }}
        navigation={{
          onSelectDate: (date) => showSpan(spanFor(span.kind, date, weekStart, agendaDays)),
          onView: showView,
          onPrev: () => showSpan(shiftSpan(span, -1)),
          onNext: () => showSpan(shiftSpan(span, 1)),
          onToday: () => showSpan(spanFor(span.kind, localDate(Date.now()), weekStart, agendaDays)),
        }}
        update={{
          updateNotice: update && !update.dismissed ? update.available : null,
          onOpenRelease: () => void window.api.update.openRelease(),
          onDismissUpdate: () => void window.api.update.dismiss(),
        }}
        onOpenSettings={() => {
          setAddingFeed(false)
          setScreen('config')
        }}
        onAddCalendar={() => {
          setAddingFeed(true)
          setScreen('config')
        }}
      />
    </TimeFormatContext>
  )
}

export default App
