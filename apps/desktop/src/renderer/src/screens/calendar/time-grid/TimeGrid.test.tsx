import { buildWeek } from '@renderer/dates/dates'
import { renderWithI18n } from '@renderer/test/render'
import { emptyDay } from '@renderer/test/time-grid'
import type { CalendarEvent, CalendarSlot } from '@renderer/types'
import { fireEvent, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TimeGrid, type TimeGridProps } from './TimeGrid'

const WEEK = buildWeek('2026-11-11', 0)
const DAY = [{ date: '2026-11-11', outside: false }]

function timeGrid(
  events: CalendarEvent[],
  days = WEEK,
  on: Partial<Pick<TimeGridProps, 'onSelectDay' | 'onOpenEvent' | 'onCreate'>> = {},
) {
  return (
    <TimeGrid
      days={days}
      events={events}
      typesByKey={new Map()}
      today="2026-11-11"
      nowMinute={600}
      weekStart={0}
      selectedDate={null}
      onSelectDay={() => {}}
      onOpenEvent={() => {}}
      onCreate={() => {}}
      drag={null}
      {...on}
    />
  )
}

function renderTimeGrid(
  days: ReturnType<typeof buildWeek>,
  onCreate: (slot: CalendarSlot) => void = () => {},
  onSelectDay: (date: string) => void = () => {},
) {
  return renderWithI18n(timeGrid([], days, { onCreate, onSelectDay }))
}

describe('TimeGrid', () => {
  it('draws a week as a table whose columns are named by the whole date', () => {
    renderTimeGrid(buildWeek('2026-11-11', 0))
    // A table, not a grid: no arrow keys move between its days.
    const table = screen.getByRole('table', { name: 'Week' })
    expect(table.tagName).toBe('TABLE')
    expect(screen.queryByRole('grid')).not.toBeInTheDocument()
    const headers = within(table).getAllByRole('columnheader')
    expect(headers).toHaveLength(7)
    expect(within(table).getByRole('columnheader', { name: 'Wednesday, November 11, 2026' })).toBeInTheDocument()
  })

  it('draws a day as a table of one column', () => {
    renderTimeGrid([{ date: '2026-11-11', outside: false }])
    const table = screen.getByRole('table', { name: 'Day' })
    expect(within(table).getAllByRole('columnheader')).toHaveLength(1)
  })

  it('creates at the slot of the first press, though the second lands elsewhere', () => {
    const onCreate = vi.fn()
    const onSelectDay = vi.fn()
    const { container } = renderTimeGrid(buildWeek('2026-11-11', 0), onCreate, onSelectDay)
    const [wednesday, thursday] = [emptyDay(container, '2026-11-11'), emptyDay(container, '2026-11-12')]
    // The first press selects the day, which opens the panel and narrows the grid under the pointer.
    fireEvent.click(wednesday, { detail: 1, clientY: 400 })
    // A pressed mouse button moves focus unless its default is prevented.
    expect(fireEvent.mouseDown(thursday, { detail: 2, clientY: 440 })).toBe(false)
    fireEvent.click(thursday, { detail: 2, clientY: 440 })
    fireEvent.dblClick(thursday, { detail: 2, clientY: 440 })
    expect(onCreate).toHaveBeenCalledExactlyOnceWith({ date: '2026-11-11', minute: 600 })
    // The second press selects nothing, so the day created on stays the one selected.
    expect(onSelectDay).toHaveBeenCalledExactlyOnceWith('2026-11-11')
  })

  it('creates where it is double-clicked when no press came before', () => {
    const onCreate = vi.fn()
    const { container } = renderTimeGrid(buildWeek('2026-11-11', 0), onCreate)
    fireEvent.dblClick(emptyDay(container, '2026-11-12'), { detail: 2, clientY: 440 })
    expect(onCreate).toHaveBeenCalledExactlyOnceWith({ date: '2026-11-12', minute: 660 })
  })
})

function allDay(title: string, date: string, until?: string): CalendarEvent {
  return {
    id: `${date} ${title}`,
    title,
    type: 'work/task',
    space: 'work',
    rank: 0,
    date,
    ...(until ? { until } : {}),
    allDay: true,
    details: [],
  }
}

/** `count` one-day objects on `date`, each taking its own lane. */
function crowd(count: number, date = '2026-11-11'): CalendarEvent[] {
  return Array.from({ length: count }, (_, index) => allDay(`Object ${index + 1}`, date))
}

const drawn = () => screen.queryAllByRole('button', { name: /^Object / })
const more = () => screen.queryAllByRole('button', { name: /more on/ })
const showLess = () => screen.queryByRole('button', { name: 'Show less' })

describe('TimeGrid all-day band', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it.each([
    ['week', WEEK],
    ['day', DAY],
  ])('draws all of five lanes in the %s view', (_, days) => {
    renderWithI18n(timeGrid(crowd(5), days))
    expect(drawn()).toHaveLength(5)
    expect(more()).toHaveLength(0)
  })

  it.each([
    ['week', WEEK],
    ['day', DAY],
  ])('draws four of six lanes in the %s view and counts the rest', (_, days) => {
    renderWithI18n(timeGrid(crowd(6), days))
    expect(drawn()).toHaveLength(4)
    expect(more()).toHaveLength(1)
    expect(screen.getByRole('button', { name: '+2 more on Wednesday, November 11, 2026' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
  })

  it('draws both of two objects with the same id in different spaces', () => {
    const trip = allDay('Object here', '2026-11-11')
    renderWithI18n(timeGrid([trip, { ...trip, space: 'home', type: 'home/task', title: 'Object there' }]))
    expect(drawn().map((bar) => bar.textContent)).toEqual(['Object here', 'Object there'])
  })

  it('counts an object spanning several days on each day it covers', () => {
    const trips = Array.from({ length: 6 }, (_, index) => allDay(`Object ${index + 1}`, '2026-11-11', '2026-11-12'))
    renderWithI18n(timeGrid(trips))
    expect(more().map((button) => button.textContent)).toEqual(['+2 more', '+2 more'])
  })

  it('expands the whole band from any day, and collapses it again, by keyboard', async () => {
    const { user } = renderWithI18n(timeGrid([...crowd(6), ...crowd(7, '2026-11-12')]))
    expect(showLess()).not.toBeInTheDocument()

    screen.getByRole('button', { name: /more on Thursday/ }).focus()
    await user.keyboard('{Enter}')
    expect(drawn()).toHaveLength(13)
    expect(more()).toHaveLength(0)
    expect(showLess()).toHaveAttribute('aria-expanded', 'true')
    expect(showLess()).toHaveFocus()

    await user.keyboard(' ')
    expect(drawn()).toHaveLength(8)
    expect(more()).toHaveLength(2)
    expect(more()[0]).toHaveFocus()
  })

  it('ignores the second press of a double-click on "+N more", wherever it lands', () => {
    const onOpenEvent = vi.fn()
    const onCreate = vi.fn()
    const { container } = renderWithI18n(timeGrid(crowd(6), WEEK, { onOpenEvent, onCreate }))
    const fifth = () => screen.getByRole('button', { name: 'Object 5' })
    const emptyBandDay = () => {
      const lanes = container.querySelector('.lane-stack')
      if (!lanes) throw new Error('No empty day in the band')
      return lanes
    }

    fireEvent.click(screen.getByRole('button', { name: /more on/ }), { detail: 1 })
    fireEvent.click(fifth(), { detail: 2 })
    fireEvent.dblClick(emptyBandDay(), { detail: 2 })
    expect(onOpenEvent).not.toHaveBeenCalled()
    expect(onCreate).not.toHaveBeenCalled()

    // The next press starts over.
    fireEvent.click(fifth(), { detail: 1 })
    expect(onOpenEvent).toHaveBeenCalledOnce()
    fireEvent.click(emptyBandDay(), { detail: 1 })
    fireEvent.dblClick(emptyBandDay(), { detail: 2 })
    expect(onCreate).toHaveBeenCalledOnce()
  })

  it('shows the band from its top when expanded, and the hour from before when collapsed', async () => {
    const scrollTo = vi.spyOn(Element.prototype, 'scrollTo')
    vi.spyOn(Element.prototype, 'scrollTop', 'get').mockReturnValue(320)
    const { user } = renderWithI18n(timeGrid(crowd(6)))
    scrollTo.mockClear()

    await user.click(screen.getByRole('button', { name: /more on/ }))
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 0 })
    await user.click(screen.getByRole('button', { name: 'Show less' }))
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 320 })
  })

  it('neither scrolls nor folds when the same days are handed again', async () => {
    const scrollTo = vi.spyOn(Element.prototype, 'scrollTo')
    const { user, rerender } = renderWithI18n(timeGrid(crowd(6)))
    await user.click(screen.getByRole('button', { name: /more on/ }))
    scrollTo.mockClear()

    rerender(timeGrid(crowd(6), buildWeek('2026-11-11', 0)))
    expect(showLess()).toBeInTheDocument()
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('scrolls when the dates change', () => {
    const scrollTo = vi.spyOn(Element.prototype, 'scrollTo')
    const { rerender } = renderWithI18n(timeGrid([]))
    scrollTo.mockClear()

    rerender(timeGrid([], buildWeek('2026-11-18', 0)))
    expect(scrollTo).toHaveBeenCalledOnce()
  })

  it('stays folded on returning to days it was expanded for', async () => {
    const { user, rerender } = renderWithI18n(timeGrid(crowd(6)))
    await user.click(screen.getByRole('button', { name: /more on/ }))

    rerender(timeGrid(crowd(6), buildWeek('2026-11-18', 0)))
    rerender(timeGrid(crowd(6), buildWeek('2026-11-11', 0)))
    expect(showLess()).not.toBeInTheDocument()
  })

  it.each([
    ['the dates change', buildWeek('2026-11-18', 0)],
    ['the view is switched', DAY],
  ])('collapses when %s', async (_, days) => {
    const events = [...crowd(6), ...crowd(6, '2026-11-18')]
    const { user, rerender } = renderWithI18n(timeGrid(events))
    await user.click(screen.getByRole('button', { name: /more on Wednesday, November 11/ }))

    rerender(timeGrid(events, days))
    expect(showLess()).not.toBeInTheDocument()
    expect(drawn()).toHaveLength(4)
  })
})
