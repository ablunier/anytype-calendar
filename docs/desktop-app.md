# apps/desktop structure

Standard electron-vite three-process layout:
- `src/main` — Electron main process and the **composition root**. Adapters are chosen
  only in the per-context modules (`auth/compose-auth.ts`, `schema/compose-schema.ts`,
  `events/compose-events.ts`, `feeds/compose-feeds.ts`), each switching once on what
  `anytype/compose-anytype.ts` returns: `{ kind: 'fake' }` under
  `ANYTYPE_CALENDAR_FAKE_AUTH=1`, or `{ kind: 'real', client }`. `composition.ts` calls them
  all, builds the `app-config.json` they share, and must run after `app` is ready
  (`safeStorage` needs that). It returns `{ auth, schema, events, feeds, preferences, updates }`,
  each group's type inferred from its compose function, and each `register*Ipc` takes only its
  own group (`registerEventsIpc` also the session and schema sync it refreshes on focus).
  Nothing under `src/main` but `index.ts` (and `squirrel-startup.ts`, `updates/auto-update.ts`,
  which only it calls) imports Electron. (Enforced by: dependency-cruiser · `main-electron-only-in-entry`.) `composeServices(platform)` takes a `CalendarPlatform`
  (`platform.ts`: the `userData` path, app version, OS and a `CalendarEncryption` over
  `safeStorage`), and each `register*Ipc` takes a `CalendarIpcRegistrar` (`handle`, `broadcast`
  to every window, `onWindowFocus`), plus `clipboard.writeText` or `shell.openExternal` where it
  needs one. `calendar-ipc.ts` registers every context's handlers (`registerCalendarIpc`, given
  a `CalendarOsActions` of `writeClipboard` and `openExternal`), and `restoreServices` in
  `composition.ts` reads back what the last run kept. `index.ts` adapts the real Electron
  objects to them and calls both, so the integration tests (`src/main/test/calendar-harness.ts`,
  see `docs/testing.md`) build the same app with a plain directory, a fake cipher and a
  recording registrar. Auth
  uses `AnytypeAuthGateway` against `http://127.0.0.1:31009` — it pairs through v2 (the user
  then picks the spaces and read/write access in Anytype) — and keeps the key in
  `<userData>/credential.bin`, encrypted with `safeStorage`
  (`EncryptedFileCredentialRepository`). Without OS encryption it falls back to the
  in-memory repository; on Linux's `basic_text` backend it persists anyway, with a
  warning. Electron reports no encryption at all on that backend unless allowed to use it,
  which `index.ts` does only under `ANYTYPE_CALENDAR_USER_DATA`, so a real Linux user without
  a keyring keeps the key in memory: a file sealed by a keyring that is missing for one launch
  would otherwise fail to decrypt and be overwritten. Every
  context's Anytype gateway shares one `AnytypeClient`. Schema and events
  each read the key through their own port (`SchemaApiKeys`, `EventsApiKeys`),
  which `compose-auth.ts` adapts from auth's credential repository as `apiKeys`; events reads
  which types go on the calendar through `EventsSourceSelection`, adapted from schema's
  selection store (`events/event-sources.ts`: only the chosen types and queries of chosen
  spaces, types first; Done, Location, the colour-by property and the panel's only where the
  last schema sync saw the type — for a query, the type it runs over — with them, since Anytype
  refuses a search `field` the space lacks; a saved From or To that sync saw the type without
  reads as the type's own dates, as the renderer draws it, since a filter on it would match
  nothing), and places a span in the machine's time zone (`LocalEventsTimeZone`). The contexts
  are linked in `context-links.ts`, which imports neither Electron nor Node core (enforced by:
  dependency-cruiser · `main-electron-only-in-entry`, `context-links-no-node-core`) and is tested
  in the `main` project: entering `connected` syncs the schema and loads the span on screen,
  and leaving it resets both (a session that stays connected — `access-checked` replacing its
  access — reads nothing again); a successful schema sync and every saved selection reload that
  span, and a sync rekeys the selection; an `unauthorized` schema or span failure signs out
  while connected (`outdated` and `unreachable` keep the key); and a window gaining focus
  re-runs both, at most once per 30 s
  (`events/events-ipc.ts`), along with `CheckAuthAccess`. That use case asks Anytype what the
  connected key reaches (`verifyApiKey`, which always asks `whoami` afresh, so a grant changed
  in Anytype shows): it fills in `access` for a key restored at launch, where it starts `null`,
  and refreshes it on focus; an outdated or unreachable Anytype leaves it as it is. The
  connected session's `access` is `{ grant }`; a null `grant` is a legacy key, paired before
  grants existed, which reaches every space with write access. `LoadEventsSpan` lets the
  newest load win, so leaving a span or changing Settings mid-load never draws a stale
  result. Edits (`RescheduleEventsObject`, `CreateEventsObject`, `SetEventsObjectDone`) write
  through `EventsWriter` — `AnytypeEventsWriter`, or in fake mode the same
  `InMemoryEventsGateway` that reads, so an edit shows on the next read — and then re-run
  `LoadEventsSpan`. A reschedule or Done request names the Source the renderer drew the object
  through (`source`, an `EventsSourceKey` the renderer reads off `CalendarEvent.type`), so a type
  and a Query that bring one object write their own keys; a Source that is gone, or does not
  bring the object, is `gone`. Meanwhile the moved or ticked object is held in `EventsSpanStore` as an
  edit in flight: `get()` is the load the use cases dispatch to, `shown()` draws the edits over
  it and is what IPC pushes, so a drag never snaps back while Anytype is asked, and a refused
  write drops it. `events-ipc.ts` validates each request (`events/edit-requests.ts`) and
  answers `not-granted` without writing unless `authAccessCanWrite(session.access)`: a
  read/write grant, or no grant of its own. The renderer reads the same rule as an
  `EditAccess` (`editAccessFor`, `snapshots/session.ts`), which turns dragging off and has a
  double-click say why; every failed edit is a toast (`useCalendarEdits`, worded by
  `screens/calendar/edit-text.ts`), and
  a create's names its object, since cancelling the dialog does not stop the create. A move is
  worked out in the domain (`rescheduleEventsPlacement`): an all-day date is written as the
  first instant of its day and a range keeps its day count, a timed one lands on the wall-clock
  minute asked for (`EventsTimeZone.at`, which a DST day would put an hour off as
  `startOfDay` plus minutes) and keeps its length. A `resize` moves the To alone, and gives one
  to an object that had none; `resize-start` moves the From alone (a move, for an object with no
  To); `clear-end` clears the To, which the writer sends as a null date. All three are refused
  for a source whose To is its From, or that has none (`eventsSourceHasEnd`). The
  panel's From and To (`EventDetail`) are a `TimeField`, typed in and read on blur or Enter
  (`parseTime`), and a `DateField`, which opens the sidebar's `MiniMonth` as a picker rather
  than `<input type="date">`, which draws in Chromium's locale and has no `gl`. Each writes as
  it is set, through the same reschedule as a drag. The panel keeps the object as last seen, so
  one an edit took out of the span still shows its new dates, with a "Go to date" link:
  `useCalendarSelection` brings the open object up to date during render (`latestDetail`,
  `screens/calendar/open-detail.ts`), and `DetailPanel` draws it as given.
  Feeds need nothing of Anytype: they are loaded from their cached copies at launch and read
  again right after the window opens, every 30 minutes and on focus (at most once per 30 s,
  `feeds/feeds-ipc.ts`), whether or not the session is connected, and leaving `connected`
  resets nothing of theirs. They follow the span events holds (`showFeedsForSpan`, on every
  `EventsSpanStore` change, and before any load the span a launch opens on): `FeedsStore`
  expands each feed's last good read over that span's window in memory, so moving between spans
  reads no feed again, and a failed read keeps the last good copy drawn, with why on its
  status. `IcalFeedsCalendarParser` expands recurrences (`RRULE`, `EXDATE`, `RECURRENCE-ID`
  overrides) with ical.js, reads a `TZID` by the feed's own `VTIMEZONE`, or by the IANA zone of
  that name through `Intl` where the feed leaves it undefined, and a date or a floating time on
  the machine's clock; a `DATE` end is exclusive. It remembers each rule's instances, so a
  second window only walks past the furthest one asked for. The subscriptions are kept in
  `<userData>/feeds.json`, in order, each URL sealed with `safeStorage` (a secret ICS address
  is a credential), and the last good copy of each in `<userData>/feeds-cache/<id>.json`, both
  owner-only; without OS encryption both stay in memory, like the key. A `FeedsSnapshot` names
  a subscription only by host, never its URL, so Settings edits an address with an empty field
  that sends one only to replace it; a new address, like an added one, is read before it is
  saved, and a refresh still reading the old one drops what it reads. An address another
  subscription already has is refused, naming the one that has it (`sameFeedsUrl` leaves out
  the scheme and a default port, and ignores the host's case but not the path's or query's).
  It is checked before the read, to spare it, and again inside the save, which is what holds
  when another change took the address meanwhile; duplicates saved before stay. The renderer merges the feeds' events into the
  span's (`snapshots/feeds.ts`, keyed by `subscriptionKey`), and they are never dragged, created or
  ticked; their panel opens a `URL` through `shell.openLink`, and the parser keeps only an
  `http(s)` one. The sidebar's plus beside Calendars opens Settings at the form that adds one.
  Before any load it opens on `defaultEventsSpan` (`events/default-span.ts`), built
  from the saved view, week start and agenda length — which is why `restoreServices` awaits those three
  preferences before restoring the session, the thing that starts that first load. `ANYTYPE_CALENDAR_FAKE_AUTH=1` swaps in `InMemoryAuthGateway` (accepted code
  `2749`, logged to the terminal, or the API key `ak_fake_2749` pasted directly), a
  separate `credential-fake.bin`,
  `InMemorySchemaGateway` (the design's four sample spaces) and `InMemoryEventsGateway`
  (the design's sample month, seeded around the current month; it ignores the window and
  returns every object of a source, as the port allows), and `InMemoryFeedsGateway`, which
  answers any `.ics` address with a sample feed (a weekly meeting with one week moved and one
  skipped, an all-day holiday and a call in New York's time), kept in `feeds-fake.json`.
  `ANYTYPE_CALENDAR_USER_DATA=<dir>`, for tests only and ignored in a packaged app, points
  `userData` at that directory before `ready` and lets `safeStorage` use `basic_text`, so
  the end-to-end tests each start from an empty profile and never touch the real one (see
  `docs/testing.md`). The schema selection is plain
  JSON in `<userData>/schema-selection.json` (`schema-selection-fake.json` in fake mode,
  since the fake space ids are not real ones), loaded alongside the key before the first
  window opens. A missing or unreadable file means onboarding was never done. The local API cannot revoke
  keys, so there is no revoke action: users delete keys in Anytype's settings.
  `src/main/<context>/` holds that context's Electron-side glue: e.g. `auth/auth-ipc.ts`,
  `schema/schema-ipc.ts` and `events/events-ipc.ts` register the IPC handlers and push
  every state change to all windows, and `auth/credential-storage.ts` and `schema/selection-storage.ts` adapt
  `safeStorage` and the filesystem (`atomic-file.ts`) to the repositories' injected ports.
- `src/shared/ipc.ts` — the IPC contract used by all three processes: channel names, the
  `SessionSnapshot`, `SchemaSnapshot`, `SchemaSelectionSnapshot` and `EventsSnapshot` the
  renderer receives (none carries the API key), and `CalendarApi`. The span on screen is
  main's: `events.showSpan` asks for one (validated with `toEventsSpan`), and the
  `EventsSnapshot` pushed back says which span it holds. An `EventsSpan` is a discriminated
  union — `{ kind: 'month', year, month }`, `{ kind: 'week' | 'day', start }`, or
  `{ kind: 'agenda', start, days }` — so each kind carries only what pins it down and no two of
  its fields can disagree. An agenda's `days` is one of `EVENTS_AGENDA_LENGTHS` (7, 14 or 28;
  `DEFAULT_AGENDA_DAYS` is 14), and `toEventsSpan` rejects any other, so main never reads a window
  the renderer made up. The length is the user's preference but rides in the span, so the span
  alone still says what to read, and its arrows step by its own `days`. Its window (`eventsSpanWindow`) reads a
  month with a week of slack either side, enough to cover the grid's padding rows whichever
  day the week starts on, and the other kinds from their first day to the end of their last,
  counted in calendar days so a change of the clocks does not shift it.
- `src/preload` — exposes `CalendarApi` to the renderer as `window.api` (plus
  `@electron-toolkit/preload`'s default API as `window.electron`). `index.d.ts` types
  `window.api` for the renderer too — `tsconfig.web.json` includes it. Every `onChange` is
  the one `subscribe(channel)` helper.
- `src/renderer/src` — the React app:
  - **No blank window**: `main.tsx` wraps `App` in `RenderErrorBoundary`, and `App` itself shows `RecoveryScreen`
    (a Reload button, `window.location.reload()`) when the first read of the session, schema, selection, events or feeds
    is rejected; a push arriving later lets it carry on. Before main first answers the window stays blank, with no
    recovery flash. A failed first read of a preference keeps its default and blocks nothing.
  - `App.tsx` is the renderer root: screen switching and theme. **Screens derive from the session**: until it is
    connected, the auth card shown is `authViewFor(session)` (`snapshots/session.ts`) of the
    snapshot main pushes (`hooks/useSession.ts`, over the generic `usePushedRead`), and
    auth buttons only send intents over `window.api`. Once connected, navigation between success / onboarding / config / calendar
    is local `useState`, not a router — four fixed screens, no URLs. Entering `connected`
    lands on the success card when the window drew the sign-in; a window whose first
    snapshot is already connected (key restored at launch, or a reload) goes straight to
    the calendar. Never key this off the phase just before `connected`: pushes can be rendered
    together, so a transient phase like `verifying` may never be drawn. One rule overrides
    the local screen: until a selection is saved (`unset`), every screen past the success
    card is onboarding, so a restored key that never finished it still gets it. Continue
    saves the Selection; Skip saves an empty selection on first run and saves nothing later.
    A failed save on either leaves onboarding up, every pick intact, with a message until a save works.
    Both actions are ignored while a save runs, so a Skip cannot queue behind a Continue.
    Settings (`screens/config`) saves each change as it is made, and `SaveSchemaSelection`
    runs those saves one at a time, in order. Both screens start their Selection only once the
    account has been read: over no types, every saved date would fall back to a default.
    The calendar's arrows, Today, mini month and view switcher only ask main for a span, through one
    module, `screens/calendar/span-navigation.ts`, which reads the clock when an intent is used. When
    the span main pushes back is another, `useCalendarSelection` clears the selected day, panel and
    create dialog during render; `CalendarScreen` is not keyed by the span, so the control that asked
    keeps focus. Switching view saves the preference *and* asks for the new span in one intent: the
    preference is only what the next launch opens on, while `span.kind` is what this window draws. The
    new span is built around `switchDateFor` —
    today when the span on screen covers it, so switching from this month lands on this week,
    and otherwise the day the span is anchored on, so a reader of another month stays there.
    An agenda starts on the day it is asked for, so from this month it starts today and from
    another on the 1st.
    The calendar's sidebar (`screens/calendar/sidebar/CalendarSidebar`) holds a mini month and the sources the
    calendar holds: the chosen spaces, each with its chosen types and then queries (`SourceTree`),
    then the subscribed calendars in their saved order (`FeedList`), every one with a toggle. Hiding is renderer-only: a Hidden source is still read, and only
    not drawn, so a toggle needs no request. One module, `screens/calendar/useCalendarVisibility.ts`, owns the
    saved visibility: what is Hidden, which spaces are folded and whether the sidebar is collapsed. The app root
    tells it the saved Selection and the feeds read so far and hands what it returns to the screen, which asks
    questions (`stateOf`, `drawn`, `isFolded`) and sends intents (`toggle`, `showAll`, `toggleFolded`,
    `toggleSidebar`) rather than reading lists of keys. `toggle` shows the sources when every one is Hidden and
    otherwise hides them all. An object two sources bring arrives as two events (`CalendarEvent.rank`, the
    source's position in the selection, types first) and `drawn` keeps only the lowest-ranked shown one, so a
    type hidden leaves an object a shown query brings drawn as the query places it. Hidden types are not
    offered by `CreateEventDialog`, and an open panel for a Hidden object closes. The Hidden keys
    (`typeSourceKey` / `querySourceKey` / `subscriptionKey`, never spaces) and whether the sidebar is collapsed are saved in
    the `calendarVisibility` section (`main/preferences/calendar-visibility.ts`), as are the spaces folded in the tree
    (`collapsedSpaces`; folding only hides the rows, never the sources). The next `toggle` forgets the keys of a removed
    subscription, and of a source the saved selection no longer holds in a chosen space. It reads the selection
    (`selectedSourceKeys`), not the synced sources, so nothing is forgotten before a schema sync, and nothing is
    until both the saved selection and the feeds have been read.
    "Show all" clears every Hidden key, those of sources not read yet included.
    Every preference is held by `usePendingPushedState`: a change shows at once and is
    worked out from the latest value saved, so two toggles in a row both count whatever renders between them;
    a value main pushes replaces it, unless a save is still in flight (then it is the echo of an earlier one and the
    newer change stays). A save that fails is logged and dropped, and the pushed value shows again. A pushed
    `null` is a value unless the caller says it means nothing was saved, as `useTheme` does.
    `usePreferences` (`hooks/usePreferences.ts`) gives the ones Settings offers, each a `{ value, save }`
    over `usePreference(source, fallback)`, and Settings takes them as that one group; `useTheme` and
    `useCalendarVisibility` build on `usePendingPushedState` themselves. The mini month follows the span on
    screen (it starts over on the span's anchor whenever that changes) and steps through months on
    its own; its days are one tab stop the arrow keys move between, on into the months around it. A
    picked day asks main for `spanFor(span.kind, date)`; it marks no days that hold objects.
    The theme toggle lives in the
    calendar's top bar only; other screens follow the system theme until it is used.
    Each of these preferences is one `preference({ section, initial, parse })`
    (`main/preferences/preference.ts`): a store, a load and a save over its section of
    `app-config.json`, served by `registerPreferenceIpc`. A parser returns `undefined` for what is
    not a value, so `null` can be one; a load falls back to the initial value.
    The week-numbers preference (Settings → Calendar, off by default; ISO weeks) is saved like the
    theme, in the `weekNumbers` section of `app-config.json` (`main/preferences/week-numbers.ts`). The month grid
    draws it in a gutter beside each week row, never as a column of it: bars are positioned as
    `100% / 7` of that row. The first day of the week (Settings → Calendar, Monday by default) is
    saved the same way, in the `weekStart` section (`main/preferences/week-start.ts`), as an index with
    Monday 0 and Sunday 6; the grid, its headers and its weekend shading follow it, and a row's
    week number is that of its Thursday.
    The time format (Settings → Calendar, 24-hour by default) is saved likewise, in the `timeFormat`
    section (`main/preferences/time-format.ts`) as `'24h'` or `'12h'`. Times stay `HH:MM` in the view model;
    `formatTime` (`dates/dates.ts`) draws them, reading the format from `TimeFormatContext`
    (`screens/calendar/TimeFormatContext.ts`).
    The view a launch opens on (Settings → Calendar, the month by default) is saved the same
    way, in the `calendarView` section (`main/preferences/calendar-view.ts`) as `'month' | 'week' | 'day' | 'agenda'` —
    the same names an `EventsSpan`'s `kind` uses, so there is one vocabulary for them.
    How many days an agenda lists (Settings → Calendar, "Agenda shows": 1, 2 or 4 weeks, two by
    default) is saved in the `agendaDays` section (`main/preferences/agenda-days.ts`) as `7 | 14 | 28`;
    anything else, or nothing, reads as 14. A launch and every agenda the renderer asks for take
    it from there; changing it while an agenda is shown has main read that agenda again from the
    same first day at the new length (`events/agenda-length.ts`). The agenda's labels count weeks
    with i18next plurals (`_one` / `_other`), so a week reads "Next week".
    The app is localized into English, Spanish and Galician (`react-i18next`, resources under
    `renderer/src/i18n/locales/`). The language (Settings → Calendar) follows the OS language
    by default: `LanguageSnapshot` (`main/preferences/language.ts`, saved in the `language` section of
    `app-config.json`) is `'en' | 'es' | 'gl' | null`, where `null` — the initial value, and
    "System default" in the Select — means "follow the OS", the same shape `ThemeSnapshot`
    uses for the OS theme. Unlike the theme, which reads `prefers-color-scheme` in CSS,
    resolving `null` to an actual locale needs a JS-visible value, so it happens in the
    renderer: `resolveLocale` (`locale/locale.ts`) matches `navigator.languages` against the three
    shipped locales, and `useLocale` feeds the result to `i18next.changeLanguage` and to the page's `<html lang>`, so screen
    readers pronounce the copy right. Components read translations with
    `react-i18next`'s own `useTranslation`, not a bespoke context. Pure modules
    (`dates.ts`, `schema.ts`, `agenda.ts`) have no hook access, so they stay
    translation-free: `dates/dates.ts`'s date/weekday/time formatting takes a `locale`
    argument and calls `Intl.DateTimeFormat` directly instead of a hardcoded English table.
    Electron bundles Chromium's own ICU data, not Node's, and unlike `es`, Chromium's copy
    carries no `gl` data at all (`Intl.DateTimeFormat.supportedLocalesOf` comes back empty for
    it) — every `Intl` call for Galician would otherwise silently draw in Chromium's default
    locale instead. `dates/dates.ts` detects this (`supportsLocale`) and falls back to a
    small hardcoded Galician vocabulary table, checked against Node's own `Intl` output for
    `gl` (which, confusingly, *does* carry it) so the wording matches what real `Intl` would
    produce; `dates-gl-fallback.test.ts` forces the fallback path by mocking
    `supportedLocalesOf`, since a plain test run — under Node — never takes it otherwise. And
    `snapshots/schema.ts`/`snapshots/events.ts`'s sync-status text (`elapsedSince`, `syncViewFor`,
    `spanStatusFor`) returns a `SyncDetail`/`Elapsed` shape that a component resolves to text
    with `syncDetailText` (`sync/sync-text.ts`). `Wordmark`'s brand text and the literal Anytype
    menu breadcrumb in `SessionSection`'s revoke instructions are deliberately left
    untranslated — a product name and another app's own UI labels, not this app's copy.
  - `snapshots/` holds the only renderer modules that read the session, schema, schema selection,
    events and feeds snapshots main pushes, and turns them into view models (enforced by: Biome ·
    `rules/biome/snapshot-shapes-in-snapshots.grit`; the hooks that carry a snapshot to them are
    exempt). `snapshots/session.ts` turns a `SessionSnapshot` into the UI-local `AuthView` that
    components receive. `snapshots/schema.ts` does the same for a
    `SchemaSnapshot` (`hooks/useSchemaSync.ts`) and a `SchemaSelectionSnapshot`
    (`hooks/useSchemaSelection.ts`): it turns them into `Space[]`, `CalendarSource[]`, a
    `SyncView` and `CalendarSelection`, and turns the Selection back into the `SchemaSelection` to save.
    `screens/calendar/useCalendarData.ts` runs those derivations for the calendar screen, each memoized on the
    snapshots it reads, so a clock tick changes only the sync status, today and the current minute.
    `snapshots/events.ts` does the same for an `EventsSnapshot` (`screens/calendar/useEvents.ts`): the span
    on screen, its status, and its objects as `CalendarEvent`s in local `YYYY-MM-DD` dates
    and `HH:MM` times, keyed to their `CalendarSource` with `snapshots/schema.ts`'s `typeSourceKey`, or
    `querySourceKey` for one read through a query: a query is an `CalendarSource` too, with
    `query` set (its views) and its type's hue and dates, so the pickers, the Selection and the
    chips treat both alike. `typesInSpace` and `queriesInSpace` (`source/source-settings.ts`) split them.
    A result kept from another span is never drawn on this one. It also owns the span algebra
    the renderer needs: `spanFor` (the span a view wants around a date), `anchorOf` (the date
    a span is anchored on — the first of a month, the first day of a week or an agenda, the day itself),
    `shiftSpan` (one step in the span's own units) and `switchDateFor`.
  - `types/index.ts` holds UI-local view-model types (e.g. `AuthView`, `CalendarEvent`,
    `CalendarSource`, `Space`), deliberately kept out of the packages' domain layers — they
    describe what a component needs to draw, not what the calendar means.
  - `screens/<flow>/` — one directory per screen (`auth`, `onboarding`, `config`, `calendar`),
    each with its own subcomponents. `screens/calendar` holds all four views. Each pure module and
    hook that only the calendar uses lives there, beside what uses it, tests included, in folders by
    purpose: `month/`, `time-grid/` (the week and day views), `agenda/`, `panel/` (the Day detail and
    Event detail), `sidebar/`, `create/`, `drag/` and `event/` (what several views draw an Event
    with). The screen, its main area, top bar, navigator, visibility, selection, edits and data hooks stay at its
    top level, as does `MiniMonth`, which both the sidebar and the date picker use. `dates/`, `source/`, `snapshots/`,
    `hooks/` and the folders named for a subject (`sync/`, `anytype/`, `locale/`, `i18n/`) keep what is
    shared, and import nothing from a screen (one-way imports: `docs/architecture.md`; enforced by:
    dependency-cruiser · `renderer-shared-never-imports-screens`). `CalendarScreen`
    lays out the chrome, over a hook each for the selection (`useCalendarSelection`) and the edits
    (`useCalendarEdits`), and takes its props in groups (`reading`, `contents`,
    `visibility`, `clock`, `appearance`, `editing`, `navigation`, `update`). `mainAreaFor`
    (`screens/calendar/main-area.ts`) derives the whole main area from the span, the events to draw, the clock
    and the preferences: a message, such as everything being hidden or a failed read, or one of the views, each
    with only what it draws (the month's cells, the grid's days, the agenda's) and the span's label. `CalendarMain`
    draws it, with `MonthGrid`, `TimeGrid` or `AgendaList` for a view.
    `TimeGrid` serves the week and the day alike — they differ only in how many columns it
    draws, so it takes `days: DayColumn[]`, seven of them or one. Every drag in the views —
    a bar or either of its edges in the month grid or the all-day band, a box or its bottom edge
    in the hour grid —
    is native drag and drop through one hook, `useCalendarDrag`, held by `CalendarScreen`
    rather than by a grid so a drag can start outside the grid it lands on. A view only declares
    what can be dragged (`bar`, `barStart`, `barEnd`, `box`, `boxEnd`) and what takes a drop
    (`rowTarget`, `timeTarget`): the hook reads the pointer and the element, hands the hour grid its landing
    `preview`, and asks for the edit. It holds what is dragged as a union (`CalendarDragged`), and
    each target reports a `CalendarSlot`: a month's week row or the all-day band by the column
    under the pointer, an hour column by its day and the minute under the pointer. A target sits
    on the element the objects are drawn
    in, so the pointer over an object, the dragged one included, is still over the target. The
    browser ends and cancels it — Escape, or a drop on nothing that takes it, leaves the object
    where it was — and fires no click after it. Its one `dataTransfer` entry, which Chromium
    needs to start a drag, has the app's own type (`application/x-anytype-calendar`), so a
    text field it is dropped on pastes nothing. Where a drag lands and the edit a drop asks
    for are pure, in `screens/calendar/drag/calendar-drag.ts`; the screen redraws only when the landing moves,
    a quarter hour at a time, not with every pixel the pointer travels. A pulled edge lands by
    whole days (`stretchedEvent`: neither edge passes the other, and an end pulled to a day makes
    it the last one drawn, so a To at midnight is written on the day after). Its preview is the
    grid laid out with the object as it would be (`layOutStretchedWeek`), which keeps the
    segment being pulled mounted and unseen: a removed drag source gets no `dragend`. Targets
    cancel `dragenter` as well as `dragover`, or letting go just as the preview slides under the
    pointer drops nothing.
  - `components/ui/` — presentational primitives (Button, Card, Dialog, Select, Tag, etc.),
    barrel-exported from `components/ui/index.ts`. `Combobox` is a Select that can be typed in
    to narrow it; the caller does the matching (`optionsFor`), so it knows nothing of what it
    lists. `CreateEventDialog` uses it for the Collection field, over `collectionChoices` and
    `collectionPicksFor` (`snapshots/schema.ts`): None first, names matched ignoring case and accents,
    and same-name collections told apart by the backlinks they do not all share, or else by
    when they were last modified.
  - `components/app/` — app-level chrome shared across screens (`Wordmark`,
    `SpaceMonogram`, `TypeTile`). Only types carry a hue: their Anytype icon colour, one
    category hue per each of Anytype's ten (`snapshots/schema.ts`). Anytype gives spaces no
    colour, so a space is marked by its initial in neutral ink.
  - `source/source-settings.ts` — how a Source is drawn, asked by Settings, onboarding and
    the calendar alike: its own From and To and what it can still offer (`mappingIn`,
    `offeredMapping`), the options of each setting (`settingOptions`), a To that differs from
    From (`changedMapping`), a Query's first view until another is picked (`viewOf`) and
    which are on the calendar, chosen along with their space (`sourcesOnCalendar`). It also splits
    a space's types from its queries, picks the chosen spaces, and gives a Source's property
    labels.
  - `dates/dates.ts` — calendar grid/date math for every view, and date and time labels, over local `YYYY-MM-DD`
    dates, which compare in order as strings: `buildMonthGrid`, `buildWeek`, `addDays`, and
    the `monthLabel`/`rangeLabel`/`dayLabel` formatters. `rangeLabel`, for a week or an agenda, uses
    `Intl.DateTimeFormat`'s `formatRange`, which says only what changes between the two dates
    — the month once inside one, twice across two, the year twice only across New Year — in
    the locale's own order.
  - `screens/calendar/event/drawn-event-text.ts` — what every view draws of an Event and its
    Source (`drawnEvent`): its name or "Untitled", its hue, whether it may be moved, whether it
    has an end of its own, and its identity, the space and object together (`object-key.ts`).
    The month grid and the all-day band share one bar over it, `EventChip`.
  - `screens/calendar/event/month-layout.ts` — where a week's objects are drawn: one segment per object per
    week (`layOutWeek`), so a range is one continuous bar from its first day to its last,
    cut only at a week's edges — a month is read with a week of slack either side, so the days
    a row borrows from the adjacent months carry their objects too, dimmed but drawn, and a
    cut side is squared off and runs flush. The week and day views' all-day band reuses it with its
    own lane cap: the same problem, one row of it. Segments
    are packed into lanes so a bar keeps one vertical slot all week; past `MAX_LANES` an
    object is dropped and counted in the `+N more` of each day it covers. The bar is drawn
    by the cell its segment starts in, keeping the grid's rows and cells intact, but is
    positioned against the week row, whose columns it has to span (`event-span` in
    `styles/index.css`, which reads `--columns` and `--lane-top` from the row it sits in, so
    the same utility serves a seven-column month row and a one-column day band).
  - `screens/calendar/time-grid/AllDayBand.tsx` — collapsed, the band draws four lanes and a `+N more`
    button under each day that hides something; five lanes are all drawn, since that row
    would take the room of the bar it hides. A bar dropped on a crowded day may land among the
    hidden ones: the count goes up, and the band neither expands nor departs from its usual
    lane order to show it. Any of those buttons expands the whole band, as bars span days; the
    second press of a double-click on one is dropped, as it lands on what expanding drew there.
    Expanded, every lane is drawn and the band is no longer pinned: it scrolls away with the
    hour grid, having no scroller of its own. "Show less" in the gutter collapses it.
    `TimeGrid` holds that state: it scrolls to the top on expanding and back to the hour that
    was in view on collapsing, and collapses the band when the days change: which days they are, so an equal
    list handed again neither folds it nor moves the scroll.
  - `screens/calendar/agenda/agenda.ts` — `buildAgenda` turns an agenda span's events into the days it lists, as many
    as the span's `days`: only
    those holding something, plus today wherever the agenda covers it; all-day rows first,
    then by start time, then by name; a range on each day it covers, with which day of how
    many it is and what its time column says (its start on the first day, its end on the
    last, all day between); and where today's "now" line falls. The time column's rule is
    `timeOn` and the order of a day's rows is `compareOnDate`; the Day detail panel uses both, so
    the two views agree. `AgendaList` draws the result
    and takes nothing of the screen's chrome, so another window could reuse it. A list has no
    slots, so nothing is dragged onto or created from it; objects are edited in their panel.
  - A timed range that ends at `00:00` takes up nothing of its `until` day, in every view
    (`lastDayOf` in `dates/dates.ts`); an evening ending then is a one-day object whose box
    runs to the bottom of the hour grid. The stored dates are untouched.
  - `screens/calendar/time-grid/time-grid.ts` — where the week and day views put a day's timed objects.
    `splitDayEvents` first sends everything an hour grid cannot place to the all-day band:
    all-day objects, and ranges crossing midnight, which belong to several days at once and
    read better as one bar across them. `layOutDayColumn` then places the rest by the minute
    and packs overlapping ones into columns — a run of transitively overlapping objects is
    sized together, so a bar keeps one width throughout, though an object clear of an earlier
    one reuses the column it freed. An object with no To date is a moment, drawn at
    `MIN_SLOT_MINUTES`, not something running on to midnight. `minuteAt`, `movedPlacement`
    and `resizedPlacement` turn the pointer's height on a day's canvas into where a drag
    lands, snapped to `SNAP_MINUTES`: a move keeps the point it was held by under the pointer,
    and a resize ends at the pointer, at least one snap after its start and short of midnight.
    An end already at midnight stays there when let go at the bottom of the day, and a box
    starting too late to end a snap later writes nothing when resized.
  - Tests: pure modules have `*.test.ts` beside them, in the `renderer` Vitest project, under
    `node`. Components are `*.test.tsx` beside them in the `components` project, under
    `jsdom`, driven with `@testing-library/react` and `@testing-library/user-event` by role
    and by real key and pointer sequences, never `fireEvent` (enforced by: Biome · `rules/biome/user-event-not-fire-event.grit`; native drag and drop, which `user-event` cannot drive, takes a `biome-ignore` saying so), and asserted on roles, names and states, never on
    class names. (Enforced by: Biome · `rules/biome/no-class-name-assertions.grit`.) `renderWithI18n` (`test/render.tsx`) renders on the `en` locale, or the
    one passed as `locale`, so queries use the visible copy, `test/fixtures.ts` builds an `CalendarSource` keyed as main keys it, and
    `test/setup.ts` adds the `jest-dom` matchers and stubs the scrolling jsdom leaves out
    (`scrollTo`, `scrollIntoView`). Screens take everything as props, so they are rendered
    with no fake `window.api`. jsdom lays nothing out, so layout and visual checks (gutters,
    outlines, drag previews, where a popup is placed) are out of their reach.
    Hooks with logic of their own have a `use[A-Z]*.test.ts` beside them, a name the
    `components` project takes from `renderer` for its DOM. They run through `renderHook`,
    stub with `vi.stubGlobal` only the `window.api` members they use (and `matchMedia`, which
    jsdom lacks, per test), and feed pushed state from `fakePushedSource`
    (`test/pushed-source.ts`), whose `get()` waits until the test answers.
  - Import convention: anything outside the importing file's own directory is reached
    through the `@renderer/*` alias (`@renderer/dates/dates`), never `../..`;
    same-directory imports stay relative (`./EventChip`). (Enforced by: Biome · `rules/biome/renderer-imports-through-alias.grit`, for `../`, and `rules/biome/renderer-same-directory-relative.grit`, for the same directory.) The IPC contract is reached as
    `@shared/ipc` from every process. Each alias is declared in several places that must
    agree — `resolve.alias` in `electron.vite.config.ts` (used by `dev`/`build`), `paths`
    in `tsconfig.web.json` (and `tsconfig.node.json` for `@shared`, `tsconfig.integration.json`
    for both; used by `typecheck`),
    and `paths` in the root `tsconfig.paths.json` (used by `lint:arch`; a missing entry
    there shows up as `not-to-unresolvable` errors, not as a build failure).
