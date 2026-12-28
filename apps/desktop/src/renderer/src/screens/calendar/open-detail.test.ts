import type { CalendarEvent, DetailTarget } from '@renderer/types'
import { describe, expect, test } from 'vitest'
import { isDetailHidden, latestDetail } from './open-detail'

const report: CalendarEvent = {
  id: 'obj-report',
  title: 'Write the report',
  type: 'work:task',
  space: 'work',
  rank: 0,
  date: '2026-11-11',
  allDay: true,
  details: [],
}
const reread: CalendarEvent = { ...report, title: 'Write the final report' }
const namesake: CalendarEvent = { ...report, space: 'home' }

const open: DetailTarget = { kind: 'event', event: report }
const day: DetailTarget = { kind: 'day', date: '2026-11-11' }

describe('latestDetail', () => {
  test("takes the span's copy of the open event", () => {
    expect(latestDetail(open, [namesake, reread])).toEqual({ kind: 'event', event: reread })
  })

  test('is the same target while the event has not changed', () => {
    expect(latestDetail(open, [report])).toBe(open)
  })

  test('keeps the event as last seen once the span no longer holds it', () => {
    expect(latestDetail(open, [])).toBe(open)
    expect(latestDetail(open, [namesake])).toBe(open)
    expect(latestDetail(open, null)).toBe(open)
  })

  test('leaves a day, or nothing open, as it is', () => {
    expect(latestDetail(day, [reread])).toBe(day)
    expect(latestDetail(null, [reread])).toBeNull()
  })
})

describe('isDetailHidden', () => {
  test('is true for an event the span holds but none of its shown sources brings', () => {
    expect(isDetailHidden(open, [report], [])).toBe(true)
  })

  test('is false for one still drawn, or drawn through another source', () => {
    expect(isDetailHidden(open, [report], [report])).toBe(false)
    expect(isDetailHidden(open, [report], [{ ...report, type: 'work:query:q_open' }])).toBe(false)
  })

  test('is false for one the span no longer holds, or before the span is read', () => {
    expect(isDetailHidden(open, [], [])).toBe(false)
    expect(isDetailHidden(open, null, null)).toBe(false)
  })

  test('is false for a day, or with nothing open', () => {
    expect(isDetailHidden(day, [report], [])).toBe(false)
    expect(isDetailHidden(null, [report], [])).toBe(false)
  })
})
