import type { EventsSpan } from '@anytype-calendar/events/domain'
import type { CalendarEvent, SyncView } from '@renderer/types'
import { describe, expect, test } from 'vitest'
import { type MainAreaInputs, mainAreaFor } from './main-area'

const event: CalendarEvent = {
  id: 'obj-report',
  title: 'Write the report',
  type: 'work:task',
  space: 'work',
  rank: 0,
  date: '2026-11-11',
  allDay: true,
  details: [],
}

const failed: SyncView = { state: 'error', detail: { kind: 'unreachable' }, hasResult: false }
const syncing: SyncView = { state: 'syncing', hasResult: false }

// November 2026 starts on a Sunday; the 11th is a Wednesday.
const month: EventsSpan = { kind: 'month', year: 2026, month: 10 }
const week: EventsSpan = { kind: 'week', start: { year: 2026, month: 10, day: 11 } }
const day: EventsSpan = { kind: 'day', start: { year: 2026, month: 10, day: 11 } }
const agenda: EventsSpan = { kind: 'agenda', start: { year: 2026, month: 10, day: 3 }, days: 14 }

const area = (changes: Partial<MainAreaInputs> = {}) =>
  mainAreaFor({
    span: month,
    tracksAnything: true,
    everythingHidden: false,
    status: { state: 'synced', hasResult: true },
    events: [event],
    canCreate: true,
    today: '2026-11-03',
    nowMinute: 600,
    weekStart: 0,
    locale: 'en-GB',
    ...changes,
  })

describe('mainAreaFor', () => {
  test('says nothing is chosen before anything else', () => {
    expect(area({ tracksAnything: false, everythingHidden: true, events: null, status: failed })).toEqual({
      kind: 'nothing-chosen',
      label: 'November 2026',
    })
  })

  test('says everything is hidden before a failed read', () => {
    expect(area({ everythingHidden: true, events: null, status: failed })).toEqual({
      kind: 'everything-hidden',
      label: 'November 2026',
    })
  })

  test.each([month, week, day, agenda])('says why the $kind could not be read', (span) => {
    expect(area({ span, events: null, status: failed })).toMatchObject({
      kind: 'read-failed',
      detail: { kind: 'unreachable' },
    })
  })

  test.each([
    [month, 'November 2026'],
    [week, '9\u2009–\u200915 Nov 2026'],
    [day, 'Wednesday, 11 November 2026'],
    [agenda, '3\u2009–\u200916 Nov 2026'],
  ])('names the $kind', (span, label) => {
    expect(area({ span }).label).toBe(label)
  })

  test('draws the whole weeks of a month, from the day the week starts on', () => {
    const drawn = area({ weekStart: 6 })
    if (drawn.kind !== 'month') throw new Error(drawn.kind)
    expect(drawn.cells).toHaveLength(35)
    expect(drawn.cells[0]).toMatchObject({ date: '2026-11-01', outside: false })
    expect(drawn.cells.at(-1)).toMatchObject({ date: '2026-12-05', outside: true })
  })

  test('draws the seven days of a week, from the day the week starts on', () => {
    const drawn = area({ span: week, weekStart: 6 })
    if (drawn.kind !== 'time-grid') throw new Error(drawn.kind)
    expect(drawn.days.map(({ date }) => date)).toEqual([
      '2026-11-08',
      '2026-11-09',
      '2026-11-10',
      '2026-11-11',
      '2026-11-12',
      '2026-11-13',
      '2026-11-14',
    ])
  })

  test('draws the one day of a day', () => {
    expect(area({ span: day })).toEqual({
      kind: 'time-grid',
      label: 'Wednesday, 11 November 2026',
      days: [{ date: '2026-11-11', outside: false }],
      events: [event],
    })
  })

  test('keeps drawing the events it has when a later read fails', () => {
    expect(area({ status: failed })).toMatchObject({ kind: 'month', events: [event] })
  })

  test('says a month is empty only where nothing can be created in it', () => {
    expect(area({ events: [], canCreate: false })).toMatchObject({ kind: 'empty-month' })
    expect(area({ events: [], canCreate: true })).toMatchObject({ kind: 'month', events: [] })
  })

  test('offers today from an empty month only when the month does not hold it', () => {
    const empty = { events: [], canCreate: false }
    expect(area(empty)).toMatchObject({ offersToday: false })
    expect(area({ ...empty, today: '2026-12-03' })).toMatchObject({ offersToday: true })
  })

  test.each([week, day])('draws the hours of an empty $kind', (span) => {
    expect(area({ span, events: [], canCreate: false })).toMatchObject({ kind: 'time-grid', events: [] })
  })

  test('draws the grids with no events while the span is read', () => {
    expect(area({ events: null, status: syncing, canCreate: false })).toMatchObject({ kind: 'month', events: [] })
    expect(area({ span: week, events: null, status: syncing })).toMatchObject({ kind: 'time-grid', events: [] })
  })

  test('leaves the agenda blank while the span is read', () => {
    expect(area({ span: agenda, events: null, status: syncing })).toMatchObject({ kind: 'agenda-pending' })
  })

  test('says an agenda is empty when no day of it holds a row', () => {
    expect(area({ span: agenda, events: [] })).toEqual({
      kind: 'empty-agenda',
      label: '3\u2009–\u200916 Nov 2026',
      weeks: 2,
      startsToday: true,
      offersToday: false,
    })
    expect(area({ span: agenda, events: [], today: '2026-10-01' })).toMatchObject({
      startsToday: false,
      offersToday: true,
    })
  })

  test('lists the days of an agenda that holds something', () => {
    expect(area({ span: agenda })).toMatchObject({
      kind: 'agenda',
      start: '2026-11-03',
      days: [
        { date: '2026-11-03', isToday: true, rows: [] },
        { date: '2026-11-11', rows: [{ event }] },
      ],
    })
  })
})
