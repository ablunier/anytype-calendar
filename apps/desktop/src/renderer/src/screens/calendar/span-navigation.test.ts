import type { EventsAgendaDays, EventsSpan } from '@anytype-calendar/events/domain'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { spanNavigationFor } from './span-navigation'

const month = (year: number, m: number): EventsSpan => ({ kind: 'month', year, month: m })
const week = (year: number, m: number, day: number): EventsSpan => ({ kind: 'week', start: { year, month: m, day } })
const day = (year: number, m: number, d: number): EventsSpan => ({ kind: 'day', start: { year, month: m, day: d } })
const agenda = (year: number, m: number, d: number): EventsSpan => ({
  kind: 'agenda',
  start: { year, month: m, day: d },
  days: 14,
})

/** Months count from 0: 8 is September. */
function navigate(span: EventsSpan, settings: { weekStart?: number; agendaDays?: EventsAgendaDays } = {}) {
  const showSpan = vi.fn()
  const saveView = vi.fn()
  const navigation = spanNavigationFor({ span, weekStart: 0, agendaDays: 14, ...settings, showSpan, saveView })
  return { navigation, showSpan, saveView }
}

describe('spanNavigationFor', () => {
  it.each([
    { view: 'month', span: month(2026, 8), prev: month(2026, 7), next: month(2026, 9) },
    { view: 'week', span: week(2026, 8, 14), prev: week(2026, 8, 7), next: week(2026, 8, 21) },
    { view: 'day', span: day(2026, 8, 14), prev: day(2026, 8, 13), next: day(2026, 8, 15) },
    { view: 'agenda', span: agenda(2026, 8, 14), prev: agenda(2026, 7, 31), next: agenda(2026, 8, 28) },
  ])('steps back and on by one Span in the $view view', ({ span, prev, next }) => {
    const { navigation, showSpan, saveView } = navigate(span)
    navigation.onPrev()
    expect(showSpan).toHaveBeenLastCalledWith(prev)
    navigation.onNext()
    expect(showSpan).toHaveBeenLastCalledWith(next)
    expect(saveView).not.toHaveBeenCalled()
  })

  // With Sunday (6) first, the week of Wednesday 10 March 2027 starts on the 7th.
  it('asks for weeks and agendas as the user set them', () => {
    const { navigation, showSpan } = navigate(week(2026, 8, 13), { weekStart: 6, agendaDays: 28 })
    navigation.onSelectDate('2027-03-10')
    expect(showSpan).toHaveBeenLastCalledWith(week(2027, 2, 7))
    navigation.onView('agenda')
    expect(showSpan).toHaveBeenLastCalledWith({ ...agenda(2026, 8, 13), days: 28 })
  })

  // 10 March 2027 is a Wednesday.
  it.each([
    { view: 'month', span: month(2026, 8), wanted: month(2027, 2) },
    { view: 'week', span: week(2026, 8, 14), wanted: week(2027, 2, 8) },
    { view: 'day', span: day(2026, 8, 14), wanted: day(2027, 2, 10) },
    { view: 'agenda', span: agenda(2026, 8, 14), wanted: agenda(2027, 2, 10) },
  ])('asks for the Span around a picked day in the $view view', ({ span, wanted }) => {
    const { navigation, showSpan, saveView } = navigate(span)
    navigation.onSelectDate('2027-03-10')
    expect(showSpan).toHaveBeenCalledExactlyOnceWith(wanted)
    expect(saveView).not.toHaveBeenCalled()
  })

  // The clock reads Monday 14 September 2026.
  describe('today', () => {
    beforeEach(() => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2026-09-14T10:00:00'))
    })
    afterEach(() => vi.useRealTimers())

    it.each([
      { view: 'month', span: month(2026, 2), wanted: month(2026, 8) },
      { view: 'week', span: week(2026, 2, 9), wanted: week(2026, 8, 14) },
      { view: 'day', span: day(2026, 2, 10), wanted: day(2026, 8, 14) },
      { view: 'agenda', span: agenda(2026, 2, 10), wanted: agenda(2026, 8, 14) },
    ])('asks for the Span around today in the $view view', ({ span, wanted }) => {
      const { navigation, showSpan } = navigate(span)
      navigation.onToday()
      expect(showSpan).toHaveBeenCalledExactlyOnceWith(wanted)
    })

    it('is the day it is used, not the day the module was made', () => {
      vi.setSystemTime(new Date('2026-09-14T23:59:59'))
      const { navigation, showSpan } = navigate(day(2026, 2, 10))
      vi.setSystemTime(new Date('2026-09-15T00:00:01'))
      navigation.onToday()
      expect(showSpan).toHaveBeenCalledExactlyOnceWith(day(2026, 8, 15))
    })

    // Each Span covers today without being anchored on it.
    it.each([
      { from: 'month', span: month(2026, 8), view: 'week', wanted: week(2026, 8, 14) },
      { from: 'month', span: month(2026, 8), view: 'day', wanted: day(2026, 8, 14) },
      { from: 'month', span: month(2026, 8), view: 'agenda', wanted: agenda(2026, 8, 14) },
      { from: 'week', span: week(2026, 8, 14), view: 'month', wanted: month(2026, 8) },
      { from: 'day', span: day(2026, 8, 14), view: 'week', wanted: week(2026, 8, 14) },
      { from: 'agenda', span: agenda(2026, 8, 10), view: 'day', wanted: day(2026, 8, 14) },
    ] as const)('switches from the $from to the $view view on today', ({ span, view, wanted }) => {
      const { navigation, showSpan, saveView } = navigate(span)
      navigation.onView(view)
      expect(showSpan).toHaveBeenCalledExactlyOnceWith(wanted)
      expect(saveView).toHaveBeenCalledExactlyOnceWith(view)
    })

    // 1 March 2026 is a Sunday, so its week starts on 23 February.
    it.each([
      { from: 'month', span: month(2026, 2), view: 'week', wanted: week(2026, 1, 23) },
      { from: 'month', span: month(2026, 2), view: 'day', wanted: day(2026, 2, 1) },
      { from: 'month', span: month(2026, 2), view: 'agenda', wanted: agenda(2026, 2, 1) },
      { from: 'week', span: week(2026, 2, 9), view: 'month', wanted: month(2026, 2) },
      { from: 'day', span: day(2026, 2, 10), view: 'week', wanted: week(2026, 2, 9) },
      { from: 'agenda', span: agenda(2026, 2, 10), view: 'day', wanted: day(2026, 2, 10) },
    ] as const)('switches from the $from to the $view view where it is anchored', ({ span, view, wanted }) => {
      const { navigation, showSpan } = navigate(span)
      navigation.onView(view)
      expect(showSpan).toHaveBeenCalledExactlyOnceWith(wanted)
    })

    it('covers the new day for a view switched just after midnight', () => {
      vi.setSystemTime(new Date('2026-09-15T23:59:59'))
      const { navigation, showSpan } = navigate(week(2026, 8, 14))
      vi.setSystemTime(new Date('2026-09-16T00:00:01'))
      navigation.onView('day')
      expect(showSpan).toHaveBeenCalledExactlyOnceWith(day(2026, 8, 16))
    })
  })
})
