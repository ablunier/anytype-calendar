import {
  createRequestFor,
  eventsFor,
  localDate,
  moveRequestFor,
  setDoneRequestFor,
  shownSpanFor,
  spanFor,
  spanStatusFor,
} from '@renderer/snapshots/events'
import { typesFor } from '@renderer/snapshots/schema'
import type { CalendarEvent } from '@renderer/types'
import { type EventsEditResult, type EventsSnapshot, IpcChannel, type SchemaSnapshot } from '@shared/ipc'
import { describe, expect, test } from 'vitest'
import { latestBroadcast, PERSONAL_MEETINGS_AND_TASKS, signInWithFakeCode } from '../test/calendar-fixtures'
import { type CalendarHarness, setUpCalendarHarness } from '../test/calendar-harness'

const { launch } = setUpCalendarHarness()

const eventsReply = async (calendar: CalendarHarness) => (await calendar.invoke(IpcChannel.eventsGet)) as EventsSnapshot

const eventTitled = (events: CalendarEvent[] | null, title: string) => events?.find((event) => event.title === title)

interface LoadedMonth {
  calendar: CalendarHarness
  span: ReturnType<typeof spanFor>
  /** `YYYY-MM-DD` of a day in the span's month. */
  dateOf(day: number): string
}

// The fake Anytype seeds around the month `launch()` falls in, so the span is worked out after it.
async function launchWithMonth(): Promise<LoadedMonth> {
  const calendar = await launch()
  const today = localDate(Date.now())
  const span = spanFor('month', today, 0, 7)
  const [year, month] = today.split('-')
  await signInWithFakeCode(calendar)
  await calendar.invoke(IpcChannel.schemaSelectionSave, PERSONAL_MEETINGS_AND_TASKS)
  await calendar.invoke(IpcChannel.eventsShowSpan, span)
  await calendar.settle()
  return { calendar, span, dateOf: (day) => `${year}-${month}-${String(day).padStart(2, '0')}` }
}

async function eventInReplyAndBroadcast({ calendar, span }: LoadedMonth, title: string) {
  const inReply = eventTitled(eventsFor(await eventsReply(calendar), span), title)
  const inBroadcast = eventTitled(
    eventsFor(latestBroadcast<EventsSnapshot>(calendar, IpcChannel.eventsChanged), span),
    title,
  )
  expect(inBroadcast).toEqual(inReply)
  return inBroadcast
}

describe('loading a span', () => {
  test('replies with the span and broadcasts it loaded', async () => {
    const { calendar, span } = await launchWithMonth()

    const reply = await eventsReply(calendar)
    expect(spanStatusFor(reply, span, Date.now())).toMatchObject({ state: 'synced', hasResult: true })
    expect(shownSpanFor(reply, 'month', localDate(Date.now()), 7)).toEqual(span)
    const titles = eventsFor(reply, span)?.map((event) => event.title)
    expect(titles).toEqual(expect.arrayContaining(['Weekly planning', 'Standup', 'Close the week']))
    const broadcast = latestBroadcast<EventsSnapshot>(calendar, IpcChannel.eventsChanged)
    expect(eventsFor(broadcast, span)).toEqual(eventsFor(reply, span))
  })

  test('is refused for a value that is not a span', async () => {
    const calendar = await launch()

    await expect(calendar.invoke(IpcChannel.eventsShowSpan, { kind: 'fortnight' })).rejects.toThrow('not a span')
  })
})

describe('editing events', () => {
  test('creating an event adds it to the reply and the broadcast span', async () => {
    const month = await launchWithMonth()
    const { calendar, dateOf } = month
    const meeting = typesFor((await calendar.invoke(IpcChannel.schemaGet)) as SchemaSnapshot).find(
      ({ key }) => key === 'sp_personal:meeting',
    )
    if (!meeting) throw new Error('the fake Anytype has no Meeting type')

    const outcome = await calendar.invoke(
      IpcChannel.eventsCreate,
      createRequestFor(meeting, 'Dentist', { date: dateOf(15), minute: 10 * 60 }),
    )
    await calendar.settle()

    expect((outcome as EventsEditResult).ok).toBe(true)
    expect(await eventInReplyAndBroadcast(month, 'Dentist')).toMatchObject({
      date: dateOf(15),
      time: '10:00',
      type: 'sp_personal:meeting',
    })
  })

  test('rescheduling an event moves it in the reply and the broadcast span', async () => {
    const month = await launchWithMonth()
    const { calendar, span, dateOf } = month
    const standup = eventTitled(eventsFor(await eventsReply(calendar), span), 'Standup')
    if (!standup) throw new Error('the span has no Standup')
    expect(standup).toMatchObject({ date: dateOf(5), time: '09:00' })

    const outcome = await calendar.invoke(
      IpcChannel.eventsReschedule,
      moveRequestFor(standup, { date: dateOf(20), minute: 8 * 60 }),
    )
    await calendar.settle()

    expect((outcome as EventsEditResult).ok).toBe(true)
    expect(await eventInReplyAndBroadcast(month, 'Standup')).toMatchObject({ date: dateOf(20), time: '08:00' })
  })

  test('marking a task done shows it done in the reply and the broadcast span', async () => {
    const month = await launchWithMonth()
    const { calendar, span } = month
    const task = eventTitled(eventsFor(await eventsReply(calendar), span), 'Close the week')
    if (!task) throw new Error('the span has no Close the week')
    expect(task.done).toBe(false)

    const outcome = await calendar.invoke(IpcChannel.eventsSetDone, setDoneRequestFor(task, true))
    await calendar.settle()

    expect((outcome as EventsEditResult).ok).toBe(true)
    expect((await eventInReplyAndBroadcast(month, 'Close the week'))?.done).toBe(true)
  })

  test('an edit is refused while signed out', async () => {
    const calendar = await launch()

    const outcome = await calendar.invoke(IpcChannel.eventsSetDone, {
      spaceId: 'sp_personal',
      id: 'x',
      source: { kind: 'type', typeKey: 'task' },
      done: true,
    })

    expect(outcome).toEqual({ ok: false, failure: 'not-granted' })
  })
})
