import { InMemoryAuthGateway } from '@anytype-calendar/auth/infrastructure'
import type { EventsSpan } from '@anytype-calendar/events/domain'
import { InMemoryEventsGateway } from '@anytype-calendar/events/infrastructure'
import { InMemorySchemaGateway } from '@anytype-calendar/schema/infrastructure'
import { eventsFor, localDate, shownSpanFor, spanFor, spanStatusFor } from '@renderer/snapshots/events'
import { feedEventsFor } from '@renderer/snapshots/feeds'
import { selectionFor, syncViewFor, typeSourceKey, typesFor } from '@renderer/snapshots/schema'
import { apiAccessFor, authViewFor } from '@renderer/snapshots/session'
import {
  type EventsSnapshot,
  type FeedsSnapshot,
  IpcChannel,
  type SchemaSelectionSnapshot,
  type SchemaSnapshot,
  type SessionSnapshot,
} from '@shared/ipc'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { addFeed, latestBroadcast, PERSONAL_MEETINGS_AND_TASKS, signInWithFakeCode } from './test/calendar-fixtures'
import { type CalendarHarness, setUpCalendarHarness } from './test/calendar-harness'

const { launch } = setUpCalendarHarness()

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

// A test reads the day once, at its start: one read after the app's own could fall on the next day.
const today = () => localDate(Date.now())

const monthOf = (day: string) => spanFor('month', day, 0, 7)

const sessionViews = (calendar: CalendarHarness) =>
  (calendar.broadcasts(IpcChannel.sessionChanged) as SessionSnapshot[]).map(authViewFor)

const latestSchema = (calendar: CalendarHarness) => latestBroadcast<SchemaSnapshot>(calendar, IpcChannel.schemaChanged)

const latestEvents = (calendar: CalendarHarness) => latestBroadcast<EventsSnapshot>(calendar, IpcChannel.eventsChanged)

const latestFeeds = (calendar: CalendarHarness) => latestBroadcast<FeedsSnapshot>(calendar, IpcChannel.feedsChanged)

const shownSpan = (calendar: CalendarHarness) => shownSpanFor(latestEvents(calendar), 'month', today(), 7)

const broadcastCount = (calendar: CalendarHarness, channel: string) => calendar.broadcasts(channel).length

const eventStatesSince = (calendar: CalendarHarness, sent: number, span: EventsSpan) =>
  (calendar.broadcasts(IpcChannel.eventsChanged) as EventsSnapshot[])
    .slice(sent)
    .map((snapshot) => spanStatusFor(snapshot, span, Date.now()).state)

// `state` alone reads any loaded span as synced; `hasResult` is what says it holds this one.
const loadedSpan = (calendar: CalendarHarness, span: EventsSpan) =>
  spanStatusFor(latestEvents(calendar), span, Date.now())

const titlesIn = (calendar: CalendarHarness, span: EventsSpan) =>
  eventsFor(latestEvents(calendar), span)?.map(({ title }) => title)

async function signedInWithSelection(): Promise<CalendarHarness> {
  const calendar = await launch()
  await signInWithFakeCode(calendar)
  await calendar.invoke(IpcChannel.schemaSelectionSave, PERSONAL_MEETINGS_AND_TASKS)
  await calendar.settle()
  return calendar
}

describe('a new session', () => {
  test('starts a schema sync', async () => {
    const calendar = await launch()

    await signInWithFakeCode(calendar)

    expect(syncViewFor(latestSchema(calendar), Date.now()).state).toBe('synced')
    expect(typesFor(latestSchema(calendar)).map(({ key }) => key)).toContain('sp_personal:meeting')
  })

  test('loads the Events span, without waiting for the sync', async () => {
    const month = monthOf(today())
    const calendar = await launch()

    await signInWithFakeCode(calendar, { settle: false })

    // A finished sync reloads the span too, so only before it is this the session's own load.
    expect(syncViewFor(latestSchema(calendar), Date.now()).state).toBe('syncing')
    expect(eventStatesSince(calendar, 0, month)).toContain('syncing')
    await calendar.settle()
    expect(loadedSpan(calendar, month)).toMatchObject({ state: 'synced', hasResult: true })
  })
})

describe('without a session', () => {
  test('asking Events for a span loads nothing', async () => {
    const calendar = await launch()

    await calendar.invoke(IpcChannel.eventsShowSpan, monthOf(today()))

    expect(calendar.broadcasts(IpcChannel.eventsChanged)).toEqual([])
  })
})

describe('signing out', () => {
  test('resets the schema sync, and broadcasts it', async () => {
    const calendar = await signedInWithSelection()
    expect(typesFor(latestSchema(calendar))).not.toEqual([])

    await calendar.invoke(IpcChannel.authSignOut)

    expect(latestSchema(calendar)).toEqual({ phase: 'idle' })
    expect(typesFor(latestSchema(calendar))).toEqual([])
  })

  test('resets the Events span, and broadcasts it', async () => {
    const month = monthOf(today())
    const calendar = await signedInWithSelection()
    expect(titlesIn(calendar, month)).toContain('Standup')

    await calendar.invoke(IpcChannel.authSignOut)

    expect(latestEvents(calendar)).toEqual({ phase: 'idle' })
    expect(eventsFor(latestEvents(calendar), month)).toBeNull()
  })
})

describe('a key Anytype no longer accepts', () => {
  test('signs out when a schema sync finds it out', async () => {
    const calendar = await launch()
    await signInWithFakeCode(calendar)
    vi.spyOn(InMemorySchemaGateway.prototype, 'listSpaces').mockResolvedValue({ ok: false, failure: 'unauthorized' })

    await calendar.invoke(IpcChannel.schemaSync)
    await calendar.settle()

    expect(sessionViews(calendar).at(-1)).toEqual({ stage: 'start' })
  })

  test('signs out when an Events load finds it out', async () => {
    const calendar = await signedInWithSelection()
    vi.spyOn(InMemoryEventsGateway.prototype, 'listObjects').mockResolvedValue({ ok: false, failure: 'unauthorized' })

    await calendar.invoke(IpcChannel.eventsShowSpan, monthOf(today()))
    await calendar.settle()

    expect(sessionViews(calendar).at(-1)).toEqual({ stage: 'start' })
  })
})

describe('an Anytype too old for the API', () => {
  test('keeps the session when a schema sync finds it out', async () => {
    const calendar = await launch()
    await signInWithFakeCode(calendar)
    vi.spyOn(InMemorySchemaGateway.prototype, 'listSpaces').mockResolvedValue({ ok: false, failure: 'outdated' })

    await calendar.invoke(IpcChannel.schemaSync)
    await calendar.settle()

    expect(syncViewFor(latestSchema(calendar), Date.now()).state).toBe('error')
    expect(sessionViews(calendar).at(-1)).toBeNull()
  })
})

describe('a session restored at launch', () => {
  test('asks for the key’s grant, syncs the schema and loads the span', async () => {
    const month = monthOf(today())
    await signedInWithSelection()
    // A grant the first launch never saw, so only a fresh check can have brought it.
    vi.spyOn(InMemoryAuthGateway.prototype, 'verifyApiKey').mockResolvedValue({
      ok: true,
      access: { grant: { allSpaces: true, spaceIds: [], permission: 'read' } },
    })

    const second = await launch()
    await second.settle()

    const session = latestBroadcast<SessionSnapshot>(second, IpcChannel.sessionChanged)
    expect(apiAccessFor(session)).toMatchObject({ canEdit: false })
    expect(syncViewFor(latestSchema(second), Date.now()).state).toBe('synced')
    expect(loadedSpan(second, month)).toMatchObject({ state: 'synced', hasResult: true })
    expect(titlesIn(second, month)).toContain('Standup')
  })
})

describe('coming back to the window', () => {
  // Only Date is faked, before the launch the throttle counts from; the latencies stay real.
  async function focusedAfterAWhile(): Promise<CalendarHarness> {
    vi.useFakeTimers({ toFake: ['Date'] })
    const calendar = await launch()
    await signInWithFakeCode(calendar)
    // The key as the user may leave it in Anytype's settings while away.
    vi.spyOn(InMemoryAuthGateway.prototype, 'verifyApiKey').mockResolvedValue({
      ok: true,
      access: { grant: { allSpaces: true, spaceIds: [], permission: 'read' } },
    })
    vi.setSystemTime(Date.now() + 60_000)
    return calendar
  }

  test('syncs the schema again', async () => {
    const calendar = await focusedAfterAWhile()
    const sent = broadcastCount(calendar, IpcChannel.schemaChanged)

    calendar.focusWindow()
    await calendar.settle()

    const states = (calendar.broadcasts(IpcChannel.schemaChanged) as SchemaSnapshot[])
      .slice(sent)
      .map((snapshot) => syncViewFor(snapshot, Date.now()).state)
    expect(states).toEqual(['syncing', 'synced'])
  })

  test('asks for the key’s grant again, which Events edits then obey', async () => {
    const calendar = await focusedAfterAWhile()

    calendar.focusWindow()
    await calendar.settle()

    const session = latestBroadcast<SessionSnapshot>(calendar, IpcChannel.sessionChanged)
    expect(apiAccessFor(session)).toMatchObject({ canEdit: false })
    const edit = { spaceId: 'sp_personal', id: 'obj_1', source: { kind: 'type', typeKey: 'task' }, done: true }
    expect(await calendar.invoke(IpcChannel.eventsSetDone, edit)).toEqual({ ok: false, failure: 'not-granted' })
  })
})

describe('the schema', () => {
  test('saving a selection reloads the span with its sources', async () => {
    const month = monthOf(today())
    const calendar = await launch()
    await signInWithFakeCode(calendar)
    expect(titlesIn(calendar, month)).toEqual([])
    const sent = broadcastCount(calendar, IpcChannel.eventsChanged)

    await calendar.invoke(IpcChannel.schemaSelectionSave, PERSONAL_MEETINGS_AND_TASKS)
    await calendar.settle()

    expect(eventStatesSince(calendar, sent, month)).toEqual(['syncing', 'synced'])
    expect(titlesIn(calendar, month)).toEqual(expect.arrayContaining(['Standup', 'Close the week']))
  })

  test('a finished sync reloads the span', async () => {
    const month = monthOf(today())
    const calendar = await signedInWithSelection()
    const sent = broadcastCount(calendar, IpcChannel.eventsChanged)

    await calendar.invoke(IpcChannel.schemaSync)
    await calendar.settle()

    expect(eventStatesSince(calendar, sent, month)).toEqual(['syncing', 'synced'])
    expect(loadedSpan(calendar, month).hasResult).toBe(true)
  })

  test('a finished sync rewrites a type chosen under the key v1 spelled', async () => {
    const calendar = await launch()
    await signInWithFakeCode(calendar)
    const listTypes = InMemorySchemaGateway.prototype.listTypes
    vi.spyOn(InMemorySchemaGateway.prototype, 'listTypes').mockImplementation(async function (
      this: InMemorySchemaGateway,
      ...args
    ) {
      const result = await listTypes.apply(this, args)
      if (!result.ok) return result
      return {
        ...result,
        value: result.value.map((type) => (type.key === 'meeting' ? { ...type, formerKey: 'v1_meeting' } : type)),
      }
    })
    const [meeting, task] = PERSONAL_MEETINGS_AND_TASKS.types
    await calendar.invoke(IpcChannel.schemaSelectionSave, {
      ...PERSONAL_MEETINGS_AND_TASKS,
      types: [{ ...meeting, typeKey: 'v1_meeting' }, task],
    })

    await calendar.invoke(IpcChannel.schemaSync)
    await calendar.settle()

    const selection = latestBroadcast<SchemaSelectionSnapshot>(calendar, IpcChannel.schemaSelectionChanged)
    expect(selectionFor(selection, typesFor(latestSchema(calendar))).typeKeys).toEqual([
      typeSourceKey('sp_personal', 'meeting'),
      typeSourceKey('sp_personal', 'task'),
    ])
  })
})

describe('the feeds', () => {
  test('are drawn over whichever span Events shows', async () => {
    const calendar = await launch()
    await signInWithFakeCode(calendar)
    await addFeed(calendar, 'https://example.com/team.ics')
    // The fake feed's weekly meeting never ends, so any later month holds some of it.
    const march = `${new Date().getFullYear() + 1}-03`

    await calendar.invoke(IpcChannel.eventsShowSpan, spanFor('month', `${march}-01`, 0, 7))
    await calendar.settle()

    const dates = feedEventsFor(latestFeeds(calendar)).map(({ date }) => date)
    expect(dates.filter((date) => date.startsWith(march))).not.toEqual([])
  })

  test('are drawn at launch over the span the preferences open on, before any sign-in', async () => {
    const first = await launch()
    await addFeed(first, 'https://example.com/team.ics')
    await first.invoke(IpcChannel.calendarViewSave, 'agenda')
    await first.invoke(IpcChannel.agendaDaysSave, 28)
    await first.settle()

    const start = today()
    const second = await launch()

    const dates = feedEventsFor(latestFeeds(second)).map(({ date }) => date)
    const [year = 0, month = 1, day = 1] = start.split('-').map(Number)
    const end = localDate(new Date(year, month - 1, day + 28).getTime())
    expect(dates).not.toEqual([])
    expect(dates.filter((date) => date < start || date >= end)).toEqual([])
  })
})

describe('the preferences', () => {
  test('the view and week start chosen decide the span a new session loads', async () => {
    const day = today()
    const calendar = await launch()
    await calendar.invoke(IpcChannel.calendarViewSave, 'week')
    await calendar.invoke(IpcChannel.weekStartSave, 6)

    await signInWithFakeCode(calendar)

    expect(shownSpan(calendar)).toEqual(spanFor('week', day, 6, 7))
  })

  test('a new agenda length reloads the agenda shown', async () => {
    const day = today()
    const calendar = await launch()
    await signInWithFakeCode(calendar)
    await calendar.invoke(IpcChannel.eventsShowSpan, spanFor('agenda', day, 0, 14))
    await calendar.settle()

    await calendar.invoke(IpcChannel.agendaDaysSave, 28)
    await calendar.settle()

    expect(shownSpan(calendar)).toEqual(spanFor('agenda', day, 0, 28))
  })
})
