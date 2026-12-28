import type { CalendarEvent } from '@renderer/types'
import { describe, expect, test } from 'vitest'
import {
  layOutDayColumn,
  MIN_SLOT_MINUTES,
  MINUTES_PER_DAY,
  minuteAt,
  minutesOf,
  movedPlacement,
  parseMinutes,
  resizedPlacement,
  splitDayEvents,
  timeOfMinute,
} from './time-grid'

const DAY = '2026-09-23'

function timed(id: string, time: string, end?: string, until?: string): CalendarEvent {
  return {
    id,
    title: id,
    type: 'sp_1:task',
    space: 'sp_1',
    rank: 0,
    date: DAY,
    time,
    allDay: false,
    details: [],
    ...(end === undefined ? {} : { end }),
    ...(until === undefined ? {} : { until }),
  }
}

const columnsOf = (segments: ReturnType<typeof layOutDayColumn>): Record<string, number[]> =>
  Object.fromEntries(segments.map((s) => [s.event.id, [s.column, s.columns]]))

describe('parseMinutes', () => {
  test('counts the minutes from midnight', () => {
    expect(parseMinutes('09:30')).toBe(570)
    expect(parseMinutes('00:00')).toBe(0)
  })

  test('reads no time from an emptied input, rather than midnight', () => {
    expect(parseMinutes('')).toBeNull()
  })
})

describe('minutesOf', () => {
  test('takes an absent time for midnight', () => {
    expect(minutesOf(undefined)).toBe(0)
    expect(minutesOf('23:45')).toBe(1425)
  })
})

describe('splitDayEvents', () => {
  test('keeps only what covers the day', () => {
    const other = { ...timed('elsewhere', '09:00', '10:00'), date: '2026-09-24', until: '2026-09-24' }
    const { timed: kept } = splitDayEvents([timed('today', '09:00', '10:00'), other], DAY)
    expect(kept.map((e) => e.id)).toEqual(['today'])
  })

  test('sends all-day objects to the band', () => {
    const allDay: CalendarEvent = {
      id: 'holiday',
      title: 'holiday',
      type: 'sp_1:task',
      space: 'sp_1',
      rank: 0,
      date: DAY,
      allDay: true,
      details: [],
    }
    const { band, timed: kept } = splitDayEvents([allDay], DAY)
    expect(band.map((e) => e.id)).toEqual(['holiday'])
    expect(kept).toEqual([])
  })

  test('sends a range crossing midnight to the band, on both of its days', () => {
    const trip = timed('trip', '18:00', '11:00', '2026-09-24')
    expect(splitDayEvents([trip], DAY).band.map((e) => e.id)).toEqual(['trip'])
    expect(splitDayEvents([trip], '2026-09-24').band.map((e) => e.id)).toEqual(['trip'])
  })

  test('keeps an evening that ends at midnight in the grid, on its one day', () => {
    const evening = timed('evening', '22:00', '00:00', '2026-09-24')
    expect(splitDayEvents([evening], DAY)).toEqual({ band: [], timed: [evening] })
    expect(splitDayEvents([evening], '2026-09-24')).toEqual({ band: [], timed: [] })
  })

  test('sends a longer range that ends at midnight to the band, short of its last day', () => {
    const trip = timed('trip', '20:00', '00:00', '2026-09-25')
    expect(splitDayEvents([trip], '2026-09-24').band).toEqual([trip])
    expect(splitDayEvents([trip], '2026-09-25')).toEqual({ band: [], timed: [] })
  })

  test('sends a timed object with no time to the band, having nowhere to sit', () => {
    const { band } = splitDayEvents([{ ...timed('vague', '09:00'), time: undefined }], DAY)
    expect(band.map((e) => e.id)).toEqual(['vague'])
  })
})

describe('layOutDayColumn', () => {
  test('places an object over the minutes it covers', () => {
    const [segment] = layOutDayColumn([timed('a', '09:30', '11:00')])
    expect(segment).toMatchObject({ startMinute: 570, endMinute: 660, column: 0, columns: 1 })
  })

  test('runs an object that ends at midnight to the bottom of the day', () => {
    const [segment] = layOutDayColumn([timed('a', '22:00', '00:00', '2026-09-24')])
    expect(segment).toMatchObject({ startMinute: 1320, endMinute: 1440 })
  })

  test('gives objects that do not overlap the same column', () => {
    const segments = layOutDayColumn([timed('a', '09:00', '10:00'), timed('b', '11:00', '12:00')])
    expect(columnsOf(segments)).toEqual({ a: [0, 1], b: [0, 1] })
  })

  test('touching at an edge is not overlapping', () => {
    const segments = layOutDayColumn([timed('a', '09:00', '10:00'), timed('b', '10:00', '11:00')])
    expect(columnsOf(segments)).toEqual({ a: [0, 1], b: [0, 1] })
  })

  test('splits the width between two that overlap', () => {
    const segments = layOutDayColumn([timed('a', '09:00', '10:30'), timed('b', '10:00', '11:00')])
    expect(columnsOf(segments)).toEqual({ a: [0, 2], b: [1, 2] })
  })

  test('sizes a whole run together, so a bar keeps one width throughout', () => {
    // a overlaps b and b overlaps c, so all three are one run and share its width — even
    // though c, clear of a, takes the column a left free rather than a third one.
    const segments = layOutDayColumn([
      timed('a', '09:00', '10:00'),
      timed('b', '09:30', '11:00'),
      timed('c', '10:30', '11:30'),
    ])
    expect(columnsOf(segments)).toEqual({ a: [0, 2], b: [1, 2], c: [0, 2] })
  })

  test('widens a run to hold everything open at once', () => {
    const segments = layOutDayColumn([
      timed('a', '09:00', '12:00'),
      timed('b', '09:30', '12:00'),
      timed('c', '10:00', '12:00'),
    ])
    expect(columnsOf(segments)).toEqual({ a: [0, 3], b: [1, 3], c: [2, 3] })
  })

  test('reuses a column freed earlier in the run', () => {
    const segments = layOutDayColumn([
      timed('long', '09:00', '13:00'),
      timed('a', '09:30', '10:00'),
      timed('b', '10:30', '11:00'),
    ])
    expect(columnsOf(segments)).toEqual({ long: [0, 2], a: [1, 2], b: [1, 2] })
  })

  test('starts a fresh run once nothing is left open', () => {
    const segments = layOutDayColumn([
      timed('a', '09:00', '10:30'),
      timed('b', '10:00', '11:00'),
      timed('c', '14:00', '15:00'),
    ])
    expect(columnsOf(segments)).toEqual({ a: [0, 2], b: [1, 2], c: [0, 1] })
  })

  test('gives a zero-length object a readable height', () => {
    const [segment] = layOutDayColumn([timed('a', '09:00', '09:00')])
    expect(segment?.endMinute).toBe(540 + MIN_SLOT_MINUTES)
  })

  test('draws an object with no end as a moment, not a run to midnight', () => {
    const [segment] = layOutDayColumn([timed('a', '09:00')])
    expect(segment).toMatchObject({ startMinute: 540, endMinute: 540 + MIN_SLOT_MINUTES })
  })

  test('never runs past midnight, even for a slot that would not fit', () => {
    const [segment] = layOutDayColumn([timed('a', '23:50', '23:55')])
    expect(segment?.endMinute).toBe(MINUTES_PER_DAY)
  })

  test('is stable for objects that start and end together', () => {
    const order = (ids: string[]): string[] =>
      layOutDayColumn(ids.map((id) => timed(id, '09:00', '10:00'))).map((s) => s.event.id)
    expect(order(['b', 'a'])).toEqual(order(['a', 'b']))
  })
})

describe('minuteAt', () => {
  test('reads the minute from how far down the day the pointer is', () => {
    expect(minuteAt(300, 1200)).toBe(6 * 60)
  })

  test('keeps the minute on the day', () => {
    expect(minuteAt(-20, 1200)).toBe(0)
    expect(minuteAt(1300, 1200)).toBe(MINUTES_PER_DAY)
  })
})

describe('movedPlacement', () => {
  const drawn = { startMinute: 9 * 60 + 10, endMinute: 10 * 60 + 10 }

  test('keeps the point it is held by under the pointer, snapped to a quarter hour', () => {
    expect(movedPlacement(drawn, 20, 10 * 60 + 22)).toEqual({ startMinute: 10 * 60, endMinute: 11 * 60 })
  })

  test('keeps its length', () => {
    const { startMinute, endMinute } = movedPlacement(drawn, 0, 14 * 60 + 7)
    expect(endMinute - startMinute).toBe(60)
  })

  test('keeps it within the day', () => {
    expect(movedPlacement(drawn, 50, 10)).toEqual({ startMinute: 0, endMinute: 60 })
    expect(movedPlacement(drawn, 0, MINUTES_PER_DAY)).toEqual({
      startMinute: MINUTES_PER_DAY - 15,
      endMinute: MINUTES_PER_DAY,
    })
  })
})

describe('resizedPlacement', () => {
  const start = 9 * 60 + 10

  test('puts the end at the pointer, snapped to a quarter hour, and keeps the start', () => {
    expect(resizedPlacement(start, 10 * 60 + 38)).toEqual({ startMinute: start, endMinute: 10 * 60 + 45 })
  })

  test('never ends before a quarter hour past the start', () => {
    expect(resizedPlacement(start, 8 * 60).endMinute).toBe(9 * 60 + 25)
  })

  test('never ends at midnight', () => {
    expect(resizedPlacement(start, MINUTES_PER_DAY).endMinute).toBe(MINUTES_PER_DAY - 15)
  })
})

test('timeOfMinute writes minutes from midnight as HH:MM', () => {
  expect(timeOfMinute(0)).toBe('00:00')
  expect(timeOfMinute(9 * 60 + 5)).toBe('09:05')
})
