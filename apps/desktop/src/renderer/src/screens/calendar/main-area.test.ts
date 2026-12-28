import type { AgendaDay } from '@renderer/screens/calendar/agenda/agenda'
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

const emptyToday: AgendaDay = { date: '2026-11-03', isToday: true, rows: [], nowBefore: null }
const busyDay: AgendaDay = {
  date: '2026-11-11',
  isToday: false,
  rows: [{ event, time: { kind: 'all-day' }, ended: false }],
  nowBefore: null,
}

const area = (changes: Partial<MainAreaInputs> = {}) =>
  mainAreaFor({
    view: 'month',
    tracksAnything: true,
    everythingHidden: false,
    status: { state: 'synced', hasResult: true },
    events: [event],
    agenda: null,
    canCreate: true,
    ...changes,
  })

describe('mainAreaFor', () => {
  test('says nothing is chosen before anything else', () => {
    expect(area({ tracksAnything: false, everythingHidden: true, events: null, status: failed })).toEqual({
      kind: 'nothing-chosen',
    })
  })

  test('says everything is hidden before a failed read', () => {
    expect(area({ everythingHidden: true, events: null, status: failed })).toEqual({ kind: 'everything-hidden' })
  })

  test.each(['month', 'week', 'day', 'agenda'] as const)('says why the %s could not be read', (view) => {
    expect(area({ view, events: null, status: failed })).toEqual({
      kind: 'read-failed',
      detail: { kind: 'unreachable' },
    })
  })

  test('keeps drawing the events it has when a later read fails', () => {
    expect(area({ status: failed })).toEqual({ kind: 'month', events: [event] })
  })

  test('says a month is empty only where nothing can be created in it', () => {
    expect(area({ events: [], canCreate: false })).toEqual({ kind: 'empty-month' })
    expect(area({ events: [], canCreate: true })).toEqual({ kind: 'month', events: [] })
  })

  test.each(['week', 'day'] as const)('draws the hours of an empty %s', (view) => {
    expect(area({ view, events: [], canCreate: false })).toEqual({ kind: 'time-grid', events: [] })
  })

  test('draws the grids with no events while the span is read', () => {
    expect(area({ events: null, status: syncing, canCreate: false })).toEqual({ kind: 'month', events: [] })
    expect(area({ view: 'week', events: null, status: syncing })).toEqual({ kind: 'time-grid', events: [] })
  })

  test('leaves the agenda blank while the span is read', () => {
    expect(area({ view: 'agenda', events: null, status: syncing })).toEqual({ kind: 'agenda-pending' })
  })

  test('says an agenda is empty when no day of it holds a row', () => {
    expect(area({ view: 'agenda', events: [], agenda: [] })).toEqual({ kind: 'empty-agenda' })
    expect(area({ view: 'agenda', events: [], agenda: [emptyToday] })).toEqual({ kind: 'empty-agenda' })
  })

  test('lists the days of an agenda that holds something', () => {
    const agenda = [emptyToday, busyDay]
    expect(area({ view: 'agenda', agenda })).toEqual({ kind: 'agenda', days: agenda })
  })
})
