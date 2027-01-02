import { buildMonthGrid, chunkWeeks } from '@renderer/dates/dates'
import type { CalendarEvent } from '@renderer/types'
import { describe, expect, test } from 'vitest'
import { type EventSegment, layOutStretchedWeek, layOutWeek, MAX_LANES } from './month-layout'

/* September 2026 starts on a Tuesday, so the first row borrows 31 August and the last runs
 * into October — both edges a range can be cut at. */
const WEEKS = chunkWeeks(buildMonthGrid(2026, 8))

const [FIRST_WEEK, SECOND_WEEK] = WEEKS
const LAST_WEEK = WEEKS[WEEKS.length - 1]

const event = (id: string, date: string, until?: string): CalendarEvent => ({
  id,
  title: id,
  type: 'sp_1:task',
  space: 'sp_1',
  rank: 0,
  date,
  allDay: true,
  details: [],
  ...(until === undefined ? {} : { until }),
})

const shape = ({ event: { id }, column, span, lane, continuesBefore, continuesAfter }: EventSegment): object => ({
  id,
  column,
  span,
  lane,
  continuesBefore,
  continuesAfter,
})

describe('layOutWeek', () => {
  test('ends a timed range that ends at midnight on the day before', () => {
    const evening = { ...event('evening', '2026-09-07', '2026-09-08'), allDay: false, time: '22:00', end: '00:00' }
    const trip = { ...event('trip', '2026-09-07', '2026-09-09'), allDay: false, time: '20:00', end: '00:00' }
    const { segments } = layOutWeek([evening, trip], SECOND_WEEK)
    expect(segments.map(shape)).toEqual([
      { id: 'trip', column: 0, span: 2, lane: 0, continuesBefore: false, continuesAfter: false },
      { id: 'evening', column: 0, span: 1, lane: 1, continuesBefore: false, continuesAfter: false },
    ])
  })

  test('draws a single day as one closed column', () => {
    // 3 September 2026 is a Thursday: column 3 of the week that starts on Monday 31 August.
    const { segments, lanes, hidden } = layOutWeek([event('a', '2026-09-03')], FIRST_WEEK)
    expect(segments.map(shape)).toEqual([
      { id: 'a', column: 3, span: 1, lane: 0, continuesBefore: false, continuesAfter: false },
    ])
    expect(lanes).toBe(1)
    expect(hidden).toEqual([0, 0, 0, 0, 0, 0, 0])
  })

  test('draws a range inside one week as one bar closed at both ends', () => {
    const { segments } = layOutWeek([event('a', '2026-09-08', '2026-09-10')], SECOND_WEEK)
    expect(segments.map(shape)).toEqual([
      { id: 'a', column: 1, span: 3, lane: 0, continuesBefore: false, continuesAfter: false },
    ])
  })

  test('cuts a range at the week boundary it crosses', () => {
    const range = event('a', '2026-09-04', '2026-09-08')
    expect(layOutWeek([range], FIRST_WEEK).segments.map(shape)).toEqual([
      { id: 'a', column: 4, span: 3, lane: 0, continuesBefore: false, continuesAfter: true },
    ])
    expect(layOutWeek([range], SECOND_WEEK).segments.map(shape)).toEqual([
      { id: 'a', column: 0, span: 2, lane: 0, continuesBefore: true, continuesAfter: false },
    ])
  })

  test('runs a range through the days a row borrows from the adjacent months', () => {
    // The first row borrows 31 August; the last runs to 4 October. A month is read with a
    // week of slack either side, so those days carry their objects like any other.
    const fromAugust = event('a', '2026-08-28', '2026-09-02')
    expect(layOutWeek([fromAugust], FIRST_WEEK).segments.map(shape)).toEqual([
      { id: 'a', column: 0, span: 3, lane: 0, continuesBefore: true, continuesAfter: false },
    ])

    const intoOctober = event('b', '2026-09-29', '2026-10-06')
    expect(layOutWeek([intoOctober], LAST_WEEK).segments.map(shape)).toEqual([
      { id: 'b', column: 1, span: 6, lane: 0, continuesBefore: false, continuesAfter: true },
    ])
  })

  test('draws an object that falls only on a borrowed day', () => {
    expect(layOutWeek([event('a', '2026-08-31')], FIRST_WEEK).segments.map(shape)).toEqual([
      { id: 'a', column: 0, span: 1, lane: 0, continuesBefore: false, continuesAfter: false },
    ])
  })

  test('honours a lane cap of its own, e.g. the week view band', () => {
    const many = Array.from({ length: 5 }, (_, index) => event(`e${index}`, '2026-09-03'))
    expect(layOutWeek(many, FIRST_WEEK, 5).lanes).toBe(5)
    expect(layOutWeek(many, FIRST_WEEK, 5).hidden[3]).toBe(0)
  })

  test('leaves out an event the week does not reach', () => {
    expect(layOutWeek([event('a', '2026-09-20')], SECOND_WEEK)).toEqual({
      segments: [],
      lanes: 0,
      hidden: [0, 0, 0, 0, 0, 0, 0],
    })
  })

  test('gives overlapping events a lane each, and keeps a bar in one lane all week', () => {
    const { segments, lanes } = layOutWeek(
      [
        event('short', '2026-09-09'),
        event('long', '2026-09-07', '2026-09-11'),
        event('later', '2026-09-10', '2026-09-13'),
      ],
      SECOND_WEEK,
    )
    expect(segments.map(shape)).toEqual([
      // The longer bar takes the top lane; the two below it share the next, not overlapping.
      { id: 'long', column: 0, span: 5, lane: 0, continuesBefore: false, continuesAfter: false },
      { id: 'short', column: 2, span: 1, lane: 1, continuesBefore: false, continuesAfter: false },
      { id: 'later', column: 3, span: 4, lane: 1, continuesBefore: false, continuesAfter: false },
    ])
    expect(lanes).toBe(2)
  })

  test('stacks a day by time of day, all-day first, whatever the ids say', () => {
    const timed = (id: string, time: string): CalendarEvent => ({
      ...event(id, '2026-09-09'),
      time,
      allDay: false,
    })
    const { segments } = layOutWeek([timed('a', '10:00'), timed('b', '09:00'), event('c', '2026-09-09')], SECOND_WEEK)
    expect(segments.map(({ event: { id }, lane }) => [id, lane])).toEqual([
      ['c', 0],
      ['b', 1],
      ['a', 2],
    ])
  })

  test('drops what will not fit and counts it on each of its own days only', () => {
    const events = [
      event('a', '2026-09-07', '2026-09-13'),
      event('b', '2026-09-07', '2026-09-13'),
      event('c', '2026-09-07', '2026-09-13'),
      event('d', '2026-09-09', '2026-09-10'),
      event('e', '2026-09-09'),
    ]
    const { segments, lanes, hidden } = layOutWeek(events, SECOND_WEEK)

    expect(segments.map(({ event: { id } }) => id)).toEqual(['a', 'b', 'c'])
    expect(lanes).toBe(MAX_LANES)
    expect(hidden).toEqual([0, 0, 2, 1, 0, 0, 0])
  })
})

describe('layOutStretchedWeek', () => {
  const drawn = (segment: EventSegment): object => ({ ...shape(segment), stretch: segment.stretch })

  test('keeps the source of a preview that the lane cap drops, and counts the preview as hidden', () => {
    const full = ['a', 'b', 'c'].map((id) => event(id, '2026-09-09', '2026-09-13'))
    const pulled = event('d', '2026-09-07')
    const { segments, lanes, hidden } = layOutStretchedWeek([...full, pulled], SECOND_WEEK, {
      ...pulled,
      until: '2026-09-10',
    })

    // The preview starts first, so it takes the top lane and the last of the others is dropped.
    expect(segments.map(({ event: { id }, stretch }) => [id, stretch])).toEqual([
      ['d', 'preview'],
      ['a', undefined],
      ['b', undefined],
      ['d', 'source'],
    ])
    expect(lanes).toBe(MAX_LANES)
    expect(hidden).toEqual([0, 0, 1, 1, 1, 1, 1])

    const late = event('e', '2026-09-13')
    const dropped = layOutStretchedWeek([...full, late], SECOND_WEEK, { ...late, date: '2026-09-12' })
    expect(dropped.segments.filter(({ event: { id } }) => id === 'e').map(drawn)).toEqual([
      { id: 'e', column: 6, span: 1, lane: 0, continuesBefore: false, continuesAfter: false, stretch: 'source' },
    ])
    expect(dropped.hidden).toEqual([0, 0, 0, 0, 0, 1, 0])
  })

  test('keeps the source in its week when the preview no longer reaches it, and draws no source elsewhere', () => {
    const pulled = event('a', '2026-09-04', '2026-09-08')
    const shrunk = { ...pulled, until: '2026-09-05' }

    expect(layOutStretchedWeek([pulled], FIRST_WEEK, shrunk).segments.map(drawn)).toEqual([
      { id: 'a', column: 4, span: 2, lane: 0, continuesBefore: false, continuesAfter: false, stretch: 'preview' },
      { id: 'a', column: 4, span: 3, lane: 0, continuesBefore: false, continuesAfter: true, stretch: 'source' },
    ])
    expect(layOutStretchedWeek([pulled], SECOND_WEEK, shrunk).segments.map(drawn)).toEqual([
      { id: 'a', column: 0, span: 2, lane: 0, continuesBefore: true, continuesAfter: false, stretch: 'source' },
    ])

    const grown = layOutStretchedWeek([pulled], WEEKS[2], { ...pulled, until: '2026-09-15' })
    expect(grown.segments.map(({ stretch }) => stretch)).toEqual(['preview'])
  })
})
