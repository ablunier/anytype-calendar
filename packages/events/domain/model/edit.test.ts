import { describe, expect, test } from 'vitest'
import type { EventsTimeZone } from '../gateways/time-zone'
import {
  eventsSourceHasEnd,
  newEventsObjectDates,
  rescheduleEventsPlacement,
  toEventsReschedule,
  toEventsSlot,
  withEventsEdits,
} from './edit'
import type { EventsPlacement } from './placement'
import type { EventsTypeSource } from './source'
import type { EventsSpanLoad } from './span-load'

const HOUR_MS = 3_600_000

/**
 * One hour ahead of UTC until the clocks spring forward at 02:00 on 29 March 2026, two hours
 * ahead from then: 29 March is 23 hours long.
 */
const SPRING = Date.UTC(2026, 2, 29, 1)
const wallOffset = (wall: number): number => (wall < Date.UTC(2026, 2, 29, 2) ? 1 : 2) * HOUR_MS
const ZONE: EventsTimeZone = {
  startOfDay: ({ year, month, day }) => {
    const wall = Date.UTC(year, month, day)
    return wall - wallOffset(wall)
  },
  at: ({ year, month, day }, minute) => {
    const wall = Date.UTC(year, month, day, 0, minute)
    return wall - wallOffset(wall)
  },
  dayOf: (instant) => {
    const date = new Date(instant + (instant < SPRING ? 1 : 2) * HOUR_MS)
    return { year: date.getUTCFullYear(), month: date.getUTCMonth(), day: date.getUTCDate() }
  },
}

const march = (day: number) => ({ year: 2026, month: 2, day })

/** Epoch milliseconds of a local wall-clock time in March 2026. */
const local = (day: number, hours = 0, minutes = 0): number => ZONE.at(march(day), hours * 60 + minutes)

const object = (fields: Partial<EventsPlacement>): EventsPlacement => ({
  id: 'obj_1',
  spaceId: 'sp_1',
  source: { kind: 'type', typeKey: 'meeting' },
  rank: 0,
  title: 'Standup',
  start: local(28, 10),
  end: local(28, 11),
  allDay: false,
  ...fields,
})

describe('moving a timed object', () => {
  test('lands on the clock time asked for and keeps how long it lasts, across a change of the clocks', () => {
    const moved = rescheduleEventsPlacement(
      object({}),
      { kind: 'move', start: { day: march(29), minute: 10 * 60 } },
      ZONE,
    )
    expect(moved).toMatchObject({ start: local(29, 10), end: local(29, 11) })
    expect(moved?.start).toBe(Date.UTC(2026, 2, 29, 8))
  })

  test('keeps its time of day when moved to a slot with no minute, whichever way the clocks went', () => {
    const springDay = object({ start: local(29, 10), end: null })
    expect(
      rescheduleEventsPlacement(springDay, { kind: 'move', start: { day: march(30), minute: null } }, ZONE),
    ).toMatchObject({ start: local(30, 10), end: null })

    expect(
      rescheduleEventsPlacement(object({}), { kind: 'move', start: { day: march(29), minute: null } }, ZONE),
    ).toMatchObject({ start: local(29, 10), end: local(29, 11) })
  })
})

describe('moving an all-day object', () => {
  test('writes the first instant of the new day, and keeps how many days a range covers', () => {
    const range = object({ allDay: true, start: local(27), end: local(29) })
    expect(
      rescheduleEventsPlacement(range, { kind: 'move', start: { day: march(28), minute: null } }, ZONE),
    ).toMatchObject({ start: local(28), end: local(30) })
  })

  test('drops whatever time of day a date carried, and ignores a minute', () => {
    const odd = object({ allDay: true, start: local(27, 13, 20), end: null })
    expect(rescheduleEventsPlacement(odd, { kind: 'move', start: { day: march(2), minute: 600 } }, ZONE)).toMatchObject(
      { start: local(2), end: null },
    )
  })
})

describe('resizing', () => {
  test('moves the To date alone', () => {
    expect(
      rescheduleEventsPlacement(object({}), { kind: 'resize', end: { day: march(28), minute: 12 * 60 + 15 } }, ZONE),
    ).toMatchObject({ start: local(28, 10), end: local(28, 12, 15) })
    expect(
      rescheduleEventsPlacement(
        object({ allDay: true, start: local(27), end: null }),
        { kind: 'resize', end: { day: march(30), minute: null } },
        ZONE,
      ),
    ).toMatchObject({ start: local(27), end: local(30) })
  })

  test('refuses a To before the From', () => {
    expect(
      rescheduleEventsPlacement(object({}), { kind: 'resize', end: { day: march(28), minute: 9 * 60 } }, ZONE),
    ).toBeNull()
  })

  test('takes an all-day To on the day of a From that carries a time, and does not write it before the From', () => {
    const range = object({ allDay: true, start: local(27, 6), end: local(29, 6) })
    expect(
      rescheduleEventsPlacement(range, { kind: 'resize', end: { day: march(27), minute: null } }, ZONE),
    ).toMatchObject({ start: local(27, 6), end: local(27, 6) })
    expect(rescheduleEventsPlacement(range, { kind: 'resize', end: { day: march(26), minute: null } }, ZONE)).toBeNull()
  })

  test('takes a timed To in the minute of a From that carries seconds, and does not write it before the From', () => {
    const start = local(27, 10) + 30_000
    const range = object({ start, end: local(29, 10) + 45_000 })
    expect(
      rescheduleEventsPlacement(range, { kind: 'resize', end: { day: march(27), minute: null } }, ZONE),
    ).toMatchObject({ start, end: start })
    expect(
      rescheduleEventsPlacement(range, { kind: 'resize', end: { day: march(27), minute: 9 * 60 + 59 } }, ZONE),
    ).toBeNull()
  })

  test('gives a timed object with no To one, measured from its From, across a change of the clocks', () => {
    const moment = object({ start: local(28, 10), end: null })
    expect(
      rescheduleEventsPlacement(moment, { kind: 'resize', end: { day: march(29), minute: 11 * 60 } }, ZONE),
    ).toMatchObject({ start: local(28, 10), end: local(29, 11) })
    // No minute keeps the From's time of day, though 29 March is 23 hours long.
    const kept = rescheduleEventsPlacement(moment, { kind: 'resize', end: { day: march(29), minute: null } }, ZONE)
    expect(kept).toMatchObject({ end: local(29, 10) })
    expect(kept?.end).toBe(Date.UTC(2026, 2, 29, 8))
    expect(
      rescheduleEventsPlacement(moment, { kind: 'resize', end: { day: march(28), minute: 9 * 60 } }, ZONE),
    ).toBeNull()
  })

  test('gives an all-day object with no To one on the first instant of its day, across a change of the clocks', () => {
    const day = object({ allDay: true, start: local(28), end: null })
    expect(
      rescheduleEventsPlacement(day, { kind: 'resize', end: { day: march(28), minute: null } }, ZONE),
    ).toMatchObject({ start: local(28), end: local(28) })
    const after = rescheduleEventsPlacement(day, { kind: 'resize', end: { day: march(30), minute: 600 } }, ZONE)
    expect(after).toMatchObject({ end: local(30) })
    expect(after?.end).toBe(Date.UTC(2026, 2, 29, 22))
  })
})

describe('resizing from the start', () => {
  const to = (day: number, minute: number | null = null) => ({
    kind: 'resize-start' as const,
    start: { day: march(day), minute },
  })

  test('moves the From date alone, onto the first instant of its day when all-day', () => {
    const range = object({ allDay: true, start: local(28), end: local(31) })
    expect(rescheduleEventsPlacement(range, to(27), ZONE)).toMatchObject({ start: local(27), end: local(31) })
    expect(rescheduleEventsPlacement(range, to(31, 600), ZONE)).toMatchObject({ start: local(31), end: local(31) })
  })

  test('keeps the time of day of a timed From, across a change of the clocks', () => {
    const range = object({ start: local(28, 10), end: local(31, 11) })
    const moved = rescheduleEventsPlacement(range, to(29), ZONE)
    expect(moved).toMatchObject({ start: local(29, 10), end: local(31, 11) })
    expect(moved?.start).toBe(Date.UTC(2026, 2, 29, 8))
  })

  test('refuses a From past the To', () => {
    expect(rescheduleEventsPlacement(object({}), to(29), ZONE)).toBeNull()
    expect(
      rescheduleEventsPlacement(object({ allDay: true, start: local(27), end: local(28) }), to(29), ZONE),
    ).toBeNull()
  })

  test('moves an object with no To, which has no end to keep', () => {
    expect(rescheduleEventsPlacement(object({ end: null }), to(30), ZONE)).toMatchObject({
      start: local(30, 10),
      end: null,
    })
  })
})

describe('clearing the To date', () => {
  test('leaves the object its From alone, timed or all-day', () => {
    expect(rescheduleEventsPlacement(object({}), { kind: 'clear-end' }, ZONE)).toMatchObject({
      start: local(28, 10),
      end: null,
    })
    expect(
      rescheduleEventsPlacement(
        object({ allDay: true, start: local(27), end: local(29) }),
        { kind: 'clear-end' },
        ZONE,
      ),
    ).toMatchObject({ start: local(27), end: null })
  })
})

describe('whether a source has a To of its own', () => {
  test('only where its To is set and is not its From', () => {
    expect(eventsSourceHasEnd({ from: 'start_date', to: 'end_date' })).toBe(true)
    expect(eventsSourceHasEnd({ from: 'start_date', to: null })).toBe(false)
    expect(eventsSourceHasEnd({ from: 'due_date', to: 'due_date' })).toBe(false)
  })
})

describe('a new object', () => {
  const source: EventsTypeSource = {
    kind: 'type',
    spaceId: 'sp_1',
    typeKey: 'meeting',
    from: 'start_date',
    to: 'end_date',
    includesTime: true,
  }

  test('is timed at the slot, or at nine when it names no minute, and lasts an hour where it has a To', () => {
    expect(newEventsObjectDates(source, { day: march(29), minute: 14 * 60 + 30 }, ZONE)).toEqual({
      start_date: local(29, 14, 30),
      end_date: local(29, 15, 30),
    })
    expect(newEventsObjectDates(source, { day: march(29), minute: null }, ZONE)).toEqual({
      start_date: local(29, 9),
      end_date: local(29, 10),
    })
  })

  test('is placed on the day alone where its dates carry no time, and fills only the dates it has', () => {
    expect(newEventsObjectDates({ ...source, includesTime: false }, { day: march(29), minute: 600 }, ZONE)).toEqual({
      start_date: local(29),
      end_date: local(29),
    })
    expect(newEventsObjectDates({ ...source, to: null }, { day: march(29), minute: 600 }, ZONE)).toEqual({
      start_date: local(29, 10),
    })
  })
})

describe('reading a change from the renderer', () => {
  test('takes a slot with a minute within the day, or none', () => {
    expect(toEventsSlot({ day: march(3), minute: 0 })).toEqual({ day: march(3), minute: 0 })
    expect(toEventsSlot({ day: march(3), minute: null })).toEqual({ day: march(3), minute: null })
    expect(toEventsSlot({ day: march(3), minute: 1440 })).toBeNull()
    expect(toEventsSlot({ day: march(3), minute: 1.5 })).toBeNull()
    expect(toEventsSlot({ day: march(3) })).toBeNull()
    expect(toEventsSlot({ day: { year: 2026, month: 12, day: 1 }, minute: null })).toBeNull()
  })

  test('takes a move, a resize or a cleared To, and nothing else', () => {
    const slot = { day: march(3), minute: null }
    expect(toEventsReschedule({ kind: 'move', start: slot })).toEqual({ kind: 'move', start: slot })
    expect(toEventsReschedule({ kind: 'resize', end: slot })).toEqual({ kind: 'resize', end: slot })
    expect(toEventsReschedule({ kind: 'resize-start', start: slot })).toEqual({ kind: 'resize-start', start: slot })
    expect(toEventsReschedule({ kind: 'resize-start', end: slot })).toBeNull()
    expect(toEventsReschedule({ kind: 'clear-end', end: slot })).toEqual({ kind: 'clear-end' })
    expect(toEventsReschedule({ kind: 'resize' })).toBeNull()
    expect(toEventsReschedule({ kind: 'move', end: slot })).toBeNull()
    expect(toEventsReschedule({ kind: 'delete', start: slot })).toBeNull()
    expect(toEventsReschedule(null)).toBeNull()
  })
})

describe('drawing the edits in flight', () => {
  const standup = object({})
  const review = object({ id: 'obj_2', title: 'Review', start: local(28, 12), end: null })
  const loaded: EventsSpanLoad = {
    phase: 'loaded',
    last: { span: { kind: 'month', year: 2026, month: 2 }, objects: [standup, review], loadedAt: 0 },
  }

  test('draws each edited object in place of the one it edits, in order, the latest edit winning', () => {
    const early = { ...standup, start: local(28, 13) }
    const later = { ...standup, start: local(28, 14), end: local(28, 15) }
    const shown = withEventsEdits(loaded, [early, later])
    expect(shown.phase === 'loaded' && shown.last.objects).toEqual([review, later])
  })

  test('replaces only the copy read through the edited pick', () => {
    const query = object({ source: { kind: 'query', queryId: 'q_1' }, rank: 1, start: local(30, 9), end: null })
    const both: EventsSpanLoad = {
      phase: 'loaded',
      last: { span: { kind: 'month', year: 2026, month: 2 }, objects: [standup, query], loadedAt: 0 },
    }
    const moved = object({ start: local(29, 10) })
    const shown = withEventsEdits(both, [moved])
    expect(shown.phase === 'loaded' && shown.last.objects).toEqual([moved, query])
  })

  test('leaves the load as it is when no edit is of an object in it', () => {
    expect(withEventsEdits(loaded, [object({ id: 'obj_9' })])).toBe(loaded)
    expect(withEventsEdits(loaded, [])).toBe(loaded)
    const idle: EventsSpanLoad = { phase: 'idle' }
    expect(withEventsEdits(idle, [standup])).toBe(idle)
  })
})
