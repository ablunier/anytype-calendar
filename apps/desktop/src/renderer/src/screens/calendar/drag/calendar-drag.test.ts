import type { CalendarEvent } from '@renderer/types'
import { describe, expect, test } from 'vitest'
import {
  type CalendarDragged,
  columnAt,
  dropEdit,
  sameLanding,
  stretchedEvent,
  takesByDay,
  takesByTime,
  timedLanding,
} from './calendar-drag'

const DAY = '2026-09-23'
const NEXT = '2026-09-24'

const event: CalendarEvent = {
  id: 'standup',
  title: 'Standup',
  type: 'sp_1:meeting',
  space: 'sp_1',
  rank: 0,
  date: DAY,
  time: '09:00',
  end: '10:00',
  allDay: false,
  details: [],
}

const drawn = { startMinute: 9 * 60, endMinute: 10 * 60 }
const move: CalendarDragged = { kind: 'move', event, grab: { at: 'time', date: DAY, held: 20, drawn } }
const resize: CalendarDragged = { kind: 'resize', event, date: DAY, drawn }
const bar: CalendarDragged = { kind: 'move', event: { ...event, until: NEXT }, grab: { at: 'day', date: NEXT } }

describe('what each target takes', () => {
  test('the hour grid takes boxes and their ends, a day target takes bars', () => {
    expect([move, resize, bar].map(takesByTime)).toEqual([true, true, false])
    expect([move, resize, bar].map(takesByDay)).toEqual([false, false, true])
  })
})

describe('timedLanding', () => {
  test('lands a move on the day under the pointer, keeping the point it is held by', () => {
    expect(timedLanding(move, { date: NEXT, minute: 14 * 60 + 22 })).toEqual({
      date: NEXT,
      startMinute: 14 * 60,
      endMinute: 15 * 60,
    })
  })

  test('keeps a resize on the day it was drawn, whatever column the pointer is over', () => {
    expect(timedLanding(resize, { date: NEXT, minute: 11 * 60 })).toEqual({
      date: DAY,
      startMinute: 9 * 60,
      endMinute: 11 * 60,
    })
  })

  test('gives nothing for a bar, or away from the hour grid', () => {
    expect(timedLanding(bar, { date: DAY, minute: 600 })).toBeNull()
    expect(timedLanding(move, { date: DAY, minute: null })).toBeNull()
    expect(timedLanding(move, null)).toBeNull()
    expect(timedLanding(null, { date: DAY, minute: 600 })).toBeNull()
  })
})

describe('dropEdit', () => {
  test('moves a box to where it lands', () => {
    expect(dropEdit(move, { date: DAY, minute: 11 * 60 + 20 })).toEqual({
      kind: 'move',
      slot: { date: DAY, minute: 11 * 60 },
    })
  })

  test('moves a box to the same minute on another day', () => {
    expect(dropEdit(move, { date: NEXT, minute: 9 * 60 + 20 })).toEqual({
      kind: 'move',
      slot: { date: NEXT, minute: 9 * 60 },
    })
  })

  test('asks for nothing when a box lands where it was', () => {
    expect(dropEdit(move, { date: DAY, minute: 9 * 60 + 25 })).toBeNull()
  })

  test('resizes to where the end lands', () => {
    expect(dropEdit(resize, { date: DAY, minute: 10 * 60 + 47 })).toEqual({
      kind: 'resize',
      slot: { date: DAY, minute: 10 * 60 + 45 },
    })
  })

  test('asks for nothing when a resize lands on its own end', () => {
    expect(dropEdit(resize, { date: DAY, minute: 10 * 60 + 5 })).toBeNull()
  })

  test('leaves a midnight end alone when a resize is let go at the bottom of the day', () => {
    const evening: CalendarDragged = {
      ...resize,
      event: { ...event, time: '22:00', until: NEXT, end: '00:00' },
      drawn: { startMinute: 22 * 60, endMinute: 24 * 60 },
    }
    expect(dropEdit(evening, { date: DAY, minute: 24 * 60 - 3 })).toBeNull()
    expect(dropEdit(evening, { date: DAY, minute: 24 * 60 - 15 })).toEqual({
      kind: 'resize',
      slot: { date: DAY, minute: 24 * 60 - 15 },
    })
  })

  test('ends short of midnight a box that is only drawn down to it', () => {
    const late: CalendarDragged = { ...resize, drawn: { startMinute: 23 * 60 + 30, endMinute: 24 * 60 } }
    expect(dropEdit(late, { date: DAY, minute: 24 * 60 })).toEqual({
      kind: 'resize',
      slot: { date: DAY, minute: 24 * 60 - 15 },
    })
  })

  test('asks for nothing from a box that starts too late to end a quarter hour later', () => {
    const last: CalendarDragged = { ...resize, drawn: { startMinute: 23 * 60 + 50, endMinute: 24 * 60 } }
    expect(dropEdit(last, { date: DAY, minute: 23 * 60 })).toBeNull()
  })

  test('moves a bar by the days between the one held and the one it is dropped on, from its first', () => {
    expect(dropEdit(bar, { date: '2026-09-26', minute: null })).toEqual({
      kind: 'move',
      slot: { date: '2026-09-25', minute: null },
    })
    expect(dropEdit(bar, { date: NEXT, minute: null })).toBeNull()
  })
})

describe('pulling an edge of a bar', () => {
  const trip: CalendarEvent = {
    ...event,
    date: '2026-09-21',
    until: '2026-09-23',
    time: undefined,
    end: undefined,
    allDay: true,
  }
  const timed: CalendarEvent = { ...event, date: '2026-09-21', time: '15:00', until: '2026-09-23', end: '11:00' }
  /** 22:00 on the 21st to midnight ending the 23rd, so it is drawn through the 23rd. */
  const midnight: CalendarEvent = { ...event, date: '2026-09-21', time: '22:00', until: '2026-09-24', end: '00:00' }

  test('moves the end to the day, or the start', () => {
    expect(stretchedEvent('end', trip, '2026-09-25')).toEqual({ ...trip, until: '2026-09-25' })
    expect(stretchedEvent('start', trip, '2026-09-18')).toEqual({ ...trip, date: '2026-09-18' })
  })

  test('never inverts: each edge stops at the other', () => {
    expect(stretchedEvent('end', trip, '2026-09-14')).toEqual({ ...trip, until: '2026-09-21' })
    expect(stretchedEvent('start', trip, '2026-09-30')).toEqual({ ...trip, date: '2026-09-23' })
  })

  test('stops one day short where the times of day would put To before From', () => {
    expect(stretchedEvent('end', timed, '2026-09-21')).toEqual({ ...timed, until: '2026-09-22' })
    expect(stretchedEvent('start', timed, '2026-09-23')).toEqual({ ...timed, date: '2026-09-22' })
  })

  test('gives an object with no To one, keeping its time of day', () => {
    const single = { ...trip, until: undefined }
    expect(stretchedEvent('end', single, '2026-09-24')).toEqual({ ...single, until: '2026-09-24' })
    const moment = { ...event, end: undefined }
    expect(stretchedEvent('end', moment, NEXT)).toEqual({ ...moment, until: NEXT, end: '09:00' })
  })

  test('writes a midnight end on the day after the one it is dropped on', () => {
    expect(stretchedEvent('end', midnight, '2026-09-25')).toEqual({ ...midnight, until: '2026-09-26' })
    expect(stretchedEvent('end', midnight, '2026-09-21')).toEqual({ ...midnight, until: '2026-09-22' })
    const single = { ...event, time: '00:00', end: undefined }
    expect(stretchedEvent('end', single, NEXT)).toEqual({ ...single, until: '2026-09-25', end: '00:00' })
    expect(stretchedEvent('start', midnight, '2026-09-30')).toEqual({ ...midnight, date: '2026-09-23' })
  })

  test('is nothing where the edge stays on the day it is drawn on', () => {
    expect(stretchedEvent('end', trip, '2026-09-23')).toBeNull()
    expect(stretchedEvent('start', trip, '2026-09-21')).toBeNull()
    expect(stretchedEvent('end', midnight, '2026-09-23')).toBeNull()
    expect(stretchedEvent('end', { ...trip, until: undefined }, '2026-09-21')).toBeNull()
    expect(stretchedEvent('end', { ...trip, until: undefined }, '2026-09-01')).toBeNull()
  })

  test('is taken by days, and dropped as the date it writes', () => {
    const end: CalendarDragged = { kind: 'edge', edge: 'end', event: midnight }
    const start: CalendarDragged = { kind: 'edge', edge: 'start', event: trip }
    expect([end, start].map(takesByDay)).toEqual([true, true])
    expect([end, start].map(takesByTime)).toEqual([false, false])
    expect(dropEdit(end, { date: '2026-09-25', minute: null })).toEqual({
      kind: 'resize',
      slot: { date: '2026-09-26', minute: null },
    })
    expect(dropEdit(start, { date: '2026-09-18', minute: null })).toEqual({
      kind: 'resize-start',
      slot: { date: '2026-09-18', minute: null },
    })
    expect(dropEdit(start, { date: '2026-09-21', minute: null })).toBeNull()
  })
})

describe('sameLanding', () => {
  test('treats minutes that land on the same quarter hour as one place', () => {
    expect(sameLanding(move, { date: DAY, minute: 11 * 60 + 20 }, { date: DAY, minute: 11 * 60 + 26 })).toBe(true)
    expect(sameLanding(move, { date: DAY, minute: 11 * 60 + 20 }, { date: DAY, minute: 11 * 60 + 29 })).toBe(false)
  })

  test('tells days apart', () => {
    expect(sameLanding(move, { date: DAY, minute: 600 }, { date: NEXT, minute: 600 })).toBe(false)
    expect(sameLanding(bar, { date: DAY, minute: null }, { date: DAY, minute: null })).toBe(true)
    expect(sameLanding(bar, { date: DAY, minute: null }, { date: NEXT, minute: null })).toBe(false)
  })

  test('tells being over a target from not', () => {
    expect(sameLanding(move, null, null)).toBe(true)
    expect(sameLanding(move, null, { date: DAY, minute: 600 })).toBe(false)
  })
})

test('columnAt reads the column under the pointer, kept on the row', () => {
  expect(columnAt(250, 700, 7)).toBe(2)
  expect(columnAt(-5, 700, 7)).toBe(0)
  expect(columnAt(700, 700, 7)).toBe(6)
})
