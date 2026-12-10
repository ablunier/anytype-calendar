import { InMemoryAuthGateway } from '@anytype-calendar/auth/infrastructure'
import { InMemoryEventsGateway } from '@anytype-calendar/events/infrastructure'
import { InMemorySchemaGateway } from '@anytype-calendar/schema/infrastructure'
import { eventsFor, localDate, shownSpanFor, spanFor, spanStatusFor } from '@renderer/lib/events'
import { feedEventsFor } from '@renderer/lib/feeds'
import { syncViewFor, typesFor } from '@renderer/lib/schema'
import { apiAccessFor, authViewFor } from '@renderer/lib/session'
import {
  type EventsSnapshot,
  type FeedsSnapshot,
  IpcChannel,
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

const today = () => localDate(Date.now())

const thisMonth = () => spanFor('month', today(), 0, 7)

const sessionViews = (calendar: CalendarHarness) =>
  (calendar.broadcasts(IpcChannel.sessionChanged) as SessionSnapshot[]).map(authViewFor)

const latestSchema = (calendar: CalendarHarness) => latestBroadcast<SchemaSnapshot>(calendar, IpcChannel.schemaChanged)

const latestEvents = (calendar: CalendarHarness) => latestBroadcast<EventsSnapshot>(calendar, IpcChannel.eventsChanged)

const latestFeeds = (calendar: CalendarHarness) => latestBroadcast<FeedsSnapshot>(calendar, IpcChannel.feedsChanged)

const shownSpan = (calendar: CalendarHarness) => shownSpanFor(latestEvents(calendar), 'month', Date.now(), 7)

const broadcastCount = (calendar: CalendarHarness, channel: string) => calendar.broadcasts(channel).length

const eventStatesSince = (calendar: CalendarHarness, sent: number) =>
  (calendar.broadcasts(IpcChannel.eventsChanged) as EventsSnapshot[])
    .slice(sent)
    .map((snapshot) => spanStatusFor(snapshot, thisMonth(), Date.now()).state)

const titlesThisMonth = (calendar: CalendarHarness) =>
  eventsFor(latestEvents(calendar), thisMonth())?.map(({ title }) => title)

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
    const calendar = await launch()

    await signInWithFakeCode(calendar, { settle: false })

    // A finished sync reloads the span too, so only before it is this the session's own load.
    expect(syncViewFor(latestSchema(calendar), Date.now()).state).toBe('syncing')
    expect(eventStatesSince(calendar, 0)).toContain('syncing')
    await calendar.settle()
    expect(spanStatusFor(latestEvents(calendar), thisMonth(), Date.now()).state).toBe('synced')
  })
})

describe('without a session', () => {
  test('asking Events for a span loads nothing', async () => {
    const calendar = await launch()

    await calendar.invoke(IpcChannel.eventsShowSpan, thisMonth())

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
    const calendar = await signedInWithSelection()
    expect(titlesThisMonth(calendar)).toContain('Standup')

    await calendar.invoke(IpcChannel.authSignOut)

    expect(latestEvents(calendar)).toEqual({ phase: 'idle' })
    expect(eventsFor(latestEvents(calendar), thisMonth())).toBeNull()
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

    await calendar.invoke(IpcChannel.eventsShowSpan, thisMonth())
    await calendar.settle()

    expect(sessionViews(calendar).at(-1)).toEqual({ stage: 'start' })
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
    const edit = { spaceId: 'sp_personal', id: 'obj_1', done: true }
    expect(await calendar.invoke(IpcChannel.eventsSetDone, edit)).toEqual({ ok: false, failure: 'not-granted' })
  })
})

describe('the schema', () => {
  test('saving a selection reloads the span with its sources', async () => {
    const calendar = await launch()
    await signInWithFakeCode(calendar)
    expect(titlesThisMonth(calendar)).toEqual([])
    const sent = broadcastCount(calendar, IpcChannel.eventsChanged)

    await calendar.invoke(IpcChannel.schemaSelectionSave, PERSONAL_MEETINGS_AND_TASKS)
    await calendar.settle()

    expect(eventStatesSince(calendar, sent)).toEqual(['syncing', 'synced'])
    expect(titlesThisMonth(calendar)).toEqual(expect.arrayContaining(['Standup', 'Close the week']))
  })

  test('a finished sync reloads the span', async () => {
    const calendar = await signedInWithSelection()
    const sent = broadcastCount(calendar, IpcChannel.eventsChanged)

    await calendar.invoke(IpcChannel.schemaSync)
    await calendar.settle()

    expect(eventStatesSince(calendar, sent)).toEqual(['syncing', 'synced'])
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

    const second = await launch()

    const dates = feedEventsFor(latestFeeds(second)).map(({ date }) => date)
    const [year = 0, month = 1, day = 1] = today().split('-').map(Number)
    const end = localDate(new Date(year, month - 1, day + 28).getTime())
    expect(dates).not.toEqual([])
    expect(dates.filter((date) => date < today() || date >= end)).toEqual([])
  })
})

describe('the preferences', () => {
  test('the view and week start chosen decide the span a new session loads', async () => {
    const calendar = await launch()
    await calendar.invoke(IpcChannel.calendarViewSave, 'week')
    await calendar.invoke(IpcChannel.weekStartSave, 6)

    await signInWithFakeCode(calendar)

    expect(shownSpan(calendar)).toEqual(spanFor('week', today(), 6, 7))
  })

  test('a new agenda length reloads the agenda shown', async () => {
    const calendar = await launch()
    await signInWithFakeCode(calendar)
    await calendar.invoke(IpcChannel.eventsShowSpan, spanFor('agenda', today(), 0, 14))
    await calendar.settle()

    await calendar.invoke(IpcChannel.agendaDaysSave, 28)
    await calendar.settle()

    expect(shownSpan(calendar)).toEqual(spanFor('agenda', today(), 0, 28))
  })
})
