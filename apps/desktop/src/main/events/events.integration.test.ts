import {
  createRequestFor,
  eventsFor,
  localDate,
  moveRequestFor,
  shownSpanFor,
  spanFor,
  spanStatusFor,
} from '@renderer/lib/events'
import { typesFor } from '@renderer/lib/schema'
import type { CalendarEvent } from '@renderer/types'
import { type EventsEditResult, type EventsSnapshot, IpcChannel, type SchemaSnapshot } from '@shared/ipc'
import { describe, expect, test } from 'vitest'
import { PERSONAL_MEETINGS_AND_TASKS, signInWithFakeCode } from '../test/calendar-fixtures'
import { type CalendarHarness, setUpCalendarHarness } from '../test/calendar-harness'

const { launch } = setUpCalendarHarness()

const SPAN = spanFor('month', localDate(Date.now()), 0, 7)
const monthDate = (day: number) => `${localDate(Date.now()).slice(0, 8)}${String(day).padStart(2, '0')}`

const eventsReply = async (calendar: CalendarHarness) => (await calendar.invoke(IpcChannel.eventsGet)) as EventsSnapshot

const latestBroadcast = (calendar: CalendarHarness) =>
  (calendar.broadcasts(IpcChannel.eventsChanged) as EventsSnapshot[]).at(-1) as EventsSnapshot

const eventTitled = (events: CalendarEvent[] | null, title: string) => events?.find((event) => event.title === title)

async function launchWithSpan(): Promise<CalendarHarness> {
  const calendar = await launch()
  await signInWithFakeCode(calendar)
  await calendar.invoke(IpcChannel.schemaSelectionSave, PERSONAL_MEETINGS_AND_TASKS)
  await calendar.invoke(IpcChannel.eventsShowSpan, SPAN)
  await calendar.settle()
  return calendar
}

describe('loading a span', () => {
  test('replies with the span and broadcasts it loaded', async () => {
    const calendar = await launchWithSpan()

    const reply = await eventsReply(calendar)
    expect(spanStatusFor(reply, SPAN, Date.now())).toMatchObject({ state: 'synced', hasResult: true })
    expect(shownSpanFor(reply, 'month', Date.now(), 7)).toEqual(SPAN)
    const titles = eventsFor(reply, SPAN)?.map((event) => event.title)
    expect(titles).toEqual(expect.arrayContaining(['Weekly planning', 'Standup', 'Close the week']))
    expect(eventsFor(latestBroadcast(calendar), SPAN)).toEqual(eventsFor(reply, SPAN))
  })

  test('is refused for a value that is not a span', async () => {
    const calendar = await launchWithSpan()

    await expect(calendar.invoke(IpcChannel.eventsShowSpan, { kind: 'fortnight' })).rejects.toThrow('not a span')
  })
})

describe('editing events', () => {
  test('creating an event adds it to the broadcast span', async () => {
    const calendar = await launchWithSpan()
    const meeting = typesFor((await calendar.invoke(IpcChannel.schemaGet)) as SchemaSnapshot).find(
      ({ key }) => key === 'sp_personal:meeting',
    )
    if (!meeting) throw new Error('the fake Anytype has no Meeting type')

    const outcome = await calendar.invoke(
      IpcChannel.eventsCreate,
      createRequestFor(meeting, 'Dentist', { date: monthDate(15), minute: 600 }),
    )
    await calendar.settle()

    expect((outcome as EventsEditResult).ok).toBe(true)
    expect(eventTitled(eventsFor(latestBroadcast(calendar), SPAN), 'Dentist')).toMatchObject({
      date: monthDate(15),
      time: '10:00',
      type: 'sp_personal:meeting',
    })
  })

  test('rescheduling an event moves it in the broadcast span', async () => {
    const calendar = await launchWithSpan()
    const standup = eventTitled(eventsFor(await eventsReply(calendar), SPAN), 'Standup')
    if (!standup) throw new Error('the span has no Standup')

    const outcome = await calendar.invoke(
      IpcChannel.eventsReschedule,
      moveRequestFor(standup, { date: monthDate(20), minute: 8 * 60 }),
    )
    await calendar.settle()

    expect((outcome as EventsEditResult).ok).toBe(true)
    expect(eventTitled(eventsFor(latestBroadcast(calendar), SPAN), 'Standup')).toMatchObject({
      date: monthDate(20),
      time: '08:00',
    })
  })

  test('marking a task done shows it done in the broadcast span', async () => {
    const calendar = await launchWithSpan()
    const task = eventTitled(eventsFor(await eventsReply(calendar), SPAN), 'Close the week')
    if (!task) throw new Error('the span has no Close the week')
    expect(task.done).toBe(false)

    const outcome = await calendar.invoke(IpcChannel.eventsSetDone, { spaceId: task.space, id: task.id, done: true })
    await calendar.settle()

    expect((outcome as EventsEditResult).ok).toBe(true)
    expect(eventTitled(eventsFor(latestBroadcast(calendar), SPAN), 'Close the week')?.done).toBe(true)
  })

  test('an edit is refused while signed out', async () => {
    const calendar = await launch()

    const outcome = await calendar.invoke(IpcChannel.eventsSetDone, { spaceId: 'sp_personal', id: 'x', done: true })

    expect(outcome).toEqual({ ok: false, failure: 'not-granted' })
  })
})
