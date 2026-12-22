import type { EventsPlacement } from '@anytype-calendar/events/domain'
import type { EventsSnapshot, FeedsSnapshot, SchemaSelectionSnapshot, SchemaSnapshot } from '@shared/ipc'
import { renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { useCalendarData } from './useCalendarData'

const local = (month: number, day: number, hours = 0): number => new Date(2026, month, day, hours).getTime()
const NOW = local(8, 14, 9)

const SCHEMA: SchemaSnapshot = {
  phase: 'synced',
  last: {
    spaces: [{ id: 'sp_1', name: 'Personal', types: [], queries: [], collections: [] }],
    hasNotGrantedSpaces: false,
    syncedAt: NOW,
  },
}
const SELECTION: SchemaSelectionSnapshot = { phase: 'unset' }
const NO_FEEDS: FeedsSnapshot = { subscriptions: [], window: null, events: [] }

const placement = (start: number): EventsPlacement => ({
  id: 'obj_1',
  spaceId: 'sp_1',
  source: { kind: 'type', typeKey: 'task' },
  rank: 0,
  title: 'Ship it',
  start,
  end: null,
  allDay: false,
  details: [],
})

const SEPTEMBER = { kind: 'month', year: 2026, month: 8 } as const
const loaded = (objects: EventsPlacement[]): EventsSnapshot => ({
  phase: 'loaded',
  last: { span: SEPTEMBER, objects, loadedAt: NOW },
})

interface Props {
  events: EventsSnapshot | undefined
  feeds: FeedsSnapshot | undefined
  view: 'month' | 'week' | 'day' | 'agenda'
  agendaDays: 7 | 14
  now: number
}

const ORIGINAL_TZ = process.env.TZ

function render(initial: Partial<Props> = {}) {
  return renderHook(
    (props: Props) =>
      useCalendarData(
        { schema: SCHEMA, selection: SELECTION, events: props.events, feeds: props.feeds },
        props.view,
        props.agendaDays,
        props.now,
      ),
    {
      initialProps: {
        events: undefined,
        feeds: NO_FEEDS,
        view: 'month',
        agendaDays: 14,
        now: NOW,
        ...initial,
      } as Props,
    },
  )
}

afterEach(() => {
  if (ORIGINAL_TZ === undefined) process.env.TZ = undefined
  else process.env.TZ = ORIGINAL_TZ
})

describe('useCalendarData', () => {
  it('is null until the events have arrived', () => {
    expect(render().result.current).toBeNull()
  })

  it('keeps its derived values when only the clock moves', () => {
    const events = loaded([placement(local(8, 3, 10))])
    const { result, rerender } = render({ events })
    const first = result.current
    rerender({ events, feeds: NO_FEEDS, view: 'month', agendaDays: 14, now: NOW + 30_000 })
    expect(result.current?.events).toBe(first?.events)
    expect(result.current?.types).toBe(first?.types)
    expect(result.current?.span).toBe(first?.span)
  })

  it('follows midnight to the next day before anything is loaded', () => {
    const events: EventsSnapshot = { phase: 'idle' }
    const { result, rerender } = render({ events, view: 'day' })
    expect(result.current?.span).toEqual({ kind: 'day', start: { year: 2026, month: 8, day: 14 } })
    rerender({ events, feeds: NO_FEEDS, view: 'day', agendaDays: 14, now: local(8, 15, 0) + 1000 })
    expect(result.current?.span).toEqual({ kind: 'day', start: { year: 2026, month: 8, day: 15 } })
  })

  it('follows a change of view or agenda length before the first load', () => {
    const events: EventsSnapshot = { phase: 'idle' }
    const { result, rerender } = render({ events, view: 'month' })
    expect(result.current?.span.kind).toBe('month')
    rerender({ events, feeds: NO_FEEDS, view: 'agenda', agendaDays: 7, now: NOW })
    expect(result.current?.span).toMatchObject({ kind: 'agenda', days: 7 })
    rerender({ events, feeds: NO_FEEDS, view: 'agenda', agendaDays: 14, now: NOW })
    expect(result.current?.span).toMatchObject({ kind: 'agenda', days: 14 })
  })

  it('recomputes the events when new ones are pushed', () => {
    const { result, rerender } = render({ events: loaded([]) })
    expect(result.current?.events).toEqual([])
    rerender({ events: loaded([placement(local(8, 3, 10))]), feeds: NO_FEEDS, view: 'month', agendaDays: 14, now: NOW })
    expect(result.current?.events).toHaveLength(1)
  })

  it('merges in the events of a feed pushed later', () => {
    const events = loaded([placement(local(8, 3, 10))])
    const { result, rerender } = render({ events })
    const before = result.current?.events
    rerender({ events, feeds: { ...NO_FEEDS, window: { start: 0, end: 1 } }, view: 'month', agendaDays: 14, now: NOW })
    expect(result.current?.events).not.toBe(before)
    expect(result.current?.events).toHaveLength(1)
  })

  it('reports a failed load and keeps the events it had', () => {
    const last = { span: SEPTEMBER, objects: [placement(local(8, 3, 10))], loadedAt: NOW }
    const { result, rerender } = render({ events: { phase: 'loaded', last } })
    rerender({
      events: { phase: 'failed', span: SEPTEMBER, failure: 'unreachable', at: NOW, last },
      feeds: NO_FEEDS,
      view: 'month',
      agendaDays: 14,
      now: NOW,
    })
    expect(result.current?.status.state).toBe('error')
    expect(result.current?.events).toHaveLength(1)
  })

  it('moves the events to the new local time when the time zone changes', () => {
    process.env.TZ = 'Europe/Madrid'
    const events = loaded([placement(Date.UTC(2026, 8, 3, 13))])
    const { result, rerender } = render({ events })
    expect(result.current?.events?.[0]?.time).toBe('15:00')
    process.env.TZ = 'America/New_York'
    rerender({ events, feeds: NO_FEEDS, view: 'month', agendaDays: 14, now: NOW })
    expect(result.current?.events?.[0]?.time).toBe('09:00')
  })
})
