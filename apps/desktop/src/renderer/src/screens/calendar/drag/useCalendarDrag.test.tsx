import { buildMonthGrid, buildWeek, isoDate } from '@renderer/dates/dates'
import { MonthGrid } from '@renderer/screens/calendar/month/MonthGrid'
import { TimeGrid } from '@renderer/screens/calendar/time-grid/TimeGrid'
import { objectType } from '@renderer/test/fixtures'
import { renderWithI18n } from '@renderer/test/render'
import type { CalendarEvent, CalendarSlot, CalendarSource } from '@renderer/types'
// biome-ignore lint/plugin/user-event-not-fire-event: user-event cannot drive native drag and drop.
import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useCalendarDrag } from './useCalendarDrag'

/* jsdom lays nothing out: a week row is 700px wide, a day column 960px tall (40px an hour),
 * and a box as tall as the minutes it is drawn over. */
const WEEK_WIDTH = 700
const DAY_HEIGHT = 960
/* The hour gutter and the header row sit before the first day column, so the grids are placed
 * off the origin and the pointer is given with them: a drop must read the pointer relative to
 * the element, not from the page corner. */
const GUTTER_LEFT = 56
const HEADER_TOP = 40
const MONTH = { year: 2026, month: 10 }

/** What the browser hands a drag: the hook writes the dragged id into it and reads nothing back. */
function dragData() {
  return {
    setData: vi.fn(),
    getData: () => '',
    setDragImage: () => {},
    effectAllowed: 'none',
    dropEffect: 'none',
  }
}

/** A drag as the browser sends it: jsdom's DragEvent drops the pointer, so it is a mouse event. */
function drag(target: HTMLElement, type: string, init: { x?: number; y?: number }, dataTransfer = dragData()): boolean {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: init.x ?? 0,
    clientY: init.y ?? 0,
  })
  Object.defineProperty(event, 'dataTransfer', { value: dataTransfer })
  return fireEvent(target, event)
}

function rect(width: number, height: number, left = 0, top = 0): () => DOMRect {
  return () => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top }) as DOMRect
}

function monthEvent(day: number, over: Partial<CalendarEvent> = {}): CalendarEvent {
  return {
    id: `ev_${day}`,
    title: `Event ${day}`,
    type: 'task',
    space: 'sp_1',
    rank: 0,
    date: isoDate(MONTH.year, MONTH.month, day),
    allDay: true,
    details: [],
    ...over,
  }
}

function timedEvent(day: number, start: string, end: string, over: Partial<CalendarEvent> = {}): CalendarEvent {
  return { ...monthEvent(day, over), time: start, end, allDay: false }
}

/** The screen's drags, handed to a grid: what `CalendarScreen` does, without the rest of it. */
function useDrags(
  onMove: (event: CalendarEvent, slot: CalendarSlot) => void = vi.fn(),
  onResize: (event: CalendarEvent, slot: CalendarSlot) => void = vi.fn(),
) {
  return { drag: useCalendarDrag({ onMove, onResize }), onMove, onResize }
}

function MonthHarness({
  events,
  onMove,
  onResize,
}: {
  events: CalendarEvent[]
  onMove: (event: CalendarEvent, slot: CalendarSlot) => void
  onResize: (event: CalendarEvent, slot: CalendarSlot) => void
}): React.JSX.Element {
  const { drag } = useDrags(onMove, onResize)
  return (
    <MonthGrid
      cells={buildMonthGrid(MONTH.year, MONTH.month, 0)}
      events={events}
      typesByKey={new Map()}
      today={isoDate(MONTH.year, MONTH.month, 3)}
      showWeekNumbers={false}
      weekStart={0}
      selectedDate={null}
      focusedDay={10}
      onFocusDay={() => {}}
      onSelectDay={() => {}}
      onOpenEvent={() => {}}
      onCreate={() => {}}
      drag={drag}
    />
  )
}

function TimeHarness({
  events,
  onMove,
  onResize,
  typesByKey = new Map(),
  dragEnabled = true,
}: {
  events: CalendarEvent[]
  onMove: (event: CalendarEvent, slot: CalendarSlot) => void
  onResize: (event: CalendarEvent, slot: CalendarSlot) => void
  typesByKey?: Map<string, CalendarSource>
  dragEnabled?: boolean
}): React.JSX.Element {
  const { drag } = useDrags(onMove, onResize)
  return (
    <TimeGrid
      days={buildWeek('2026-11-11', 0)}
      events={events}
      typesByKey={typesByKey}
      today="2026-11-11"
      nowMinute={600}
      weekStart={0}
      selectedDate={null}
      onSelectDay={() => {}}
      onOpenEvent={() => {}}
      onCreate={() => {}}
      drag={dragEnabled ? drag : null}
    />
  )
}

/** The cell of `day`: a cell holding a bar is named after it too, so it is found by its date. */
const monthCell = (day: number): HTMLElement => {
  const cells = within(screen.getByRole('grid', { name: 'Month' })).getAllByRole('gridcell')
  const cell = cells.find((td) => (td as HTMLElement).dataset.day === String(day))
  if (!cell) throw new Error(`No month cell for ${day}`)
  return cell
}

const chip = (name: string | RegExp): HTMLElement => screen.getByRole('button', { name })

/** The column of `date` in the hour grid: what the pointer drops on. */
function dayCanvas(container: HTMLElement, date: string): HTMLElement {
  const slots = container.querySelector<HTMLElement>(`[data-slots="${date}"]`)
  if (!slots?.parentElement) throw new Error(`No day canvas for ${date}`)
  const canvas = slots.parentElement
  canvas.getBoundingClientRect = rect(WEEK_WIDTH / 7, DAY_HEIGHT, GUTTER_LEFT, HEADER_TOP)
  return canvas
}

/** The row of equal day columns above the hour grid. */
function bandRow(container: HTMLElement): HTMLElement {
  const row = container.querySelector<HTMLElement>('.grid-days.relative')
  if (!row) throw new Error('No all-day band row')
  row.getBoundingClientRect = rect(WEEK_WIDTH, 80, GUTTER_LEFT)
  return row
}

describe('useCalendarDrag', () => {
  it('moves a bar onto the day it is dropped on, whole days at a time', () => {
    const onMove = vi.fn()
    renderWithI18n(<MonthHarness events={[monthEvent(12)]} onMove={onMove} onResize={vi.fn()} />)
    const bar = chip('Event 12')
    bar.getBoundingClientRect = rect(WEEK_WIDTH / 7, 20)
    const dataTransfer = dragData()
    drag(bar, 'dragstart', { x: 50 }, dataTransfer)
    // Chromium starts no drag without data, and the hook writes the object it holds: its space
    // and its id, so two objects that share an id in different spaces stay apart.
    expect(dataTransfer.setData).toHaveBeenCalledExactlyOnceWith('application/x-anytype-calendar', 'sp_1\nev_12')
    // A browser only fires drop on a target that cancelled dragover.
    expect(drag(monthCell(15), 'dragover', {}, dataTransfer)).toBe(false)
    drag(monthCell(15), 'drop', {}, dataTransfer)
    expect(onMove).toHaveBeenCalledExactlyOnceWith(monthEvent(12), { date: '2026-11-15', minute: null })
  })

  it('lands the day of a bar the pointer holds, not the day the bar starts on', () => {
    const onMove = vi.fn()
    const bar = monthEvent(11, { until: '2026-11-13' })
    renderWithI18n(<MonthHarness events={[bar]} onMove={onMove} onResize={vi.fn()} />)
    const target = chip('Event 11')
    target.getBoundingClientRect = rect((WEEK_WIDTH / 7) * 3, 20, 210)
    const dataTransfer = dragData()
    // A bar of three columns, held over the middle one: the 12th.
    drag(target, 'dragstart', { x: 210 + (WEEK_WIDTH / 7) * 1.5 }, dataTransfer)
    fireEvent.dragOver(monthCell(15), { dataTransfer })
    drag(monthCell(15), 'drop', {}, dataTransfer)
    expect(onMove).toHaveBeenCalledExactlyOnceWith(bar, { date: '2026-11-14', minute: null })
  })

  it('drops a bar on the column of the band under the pointer', () => {
    const onMove = vi.fn()
    const { container } = renderWithI18n(<TimeHarness events={[monthEvent(11)]} onMove={onMove} onResize={vi.fn()} />)
    const bar = chip('Event 11')
    bar.getBoundingClientRect = rect(WEEK_WIDTH / 7, 20)
    const row = bandRow(container)
    const dataTransfer = dragData()
    drag(bar, 'dragstart', { x: 50 }, dataTransfer)
    // Monday is the first column of the week, so the fifth is Friday the 13th.
    drag(row, 'dragover', { x: GUTTER_LEFT + (WEEK_WIDTH / 7) * 4.5 }, dataTransfer)
    drag(row, 'drop', { x: GUTTER_LEFT + (WEEK_WIDTH / 7) * 4.5 }, dataTransfer)
    expect(onMove).toHaveBeenCalledExactlyOnceWith(monthEvent(11), { date: '2026-11-13', minute: null })
  })

  it('lands the day of a band bar the pointer holds, not the day the bar starts on', () => {
    const onMove = vi.fn()
    const bar = monthEvent(11, { until: '2026-11-13' })
    const { container } = renderWithI18n(<TimeHarness events={[bar]} onMove={onMove} onResize={vi.fn()} />)
    const target = chip('Event 11')
    target.getBoundingClientRect = rect((WEEK_WIDTH / 7) * 3, 20, GUTTER_LEFT)
    const row = bandRow(container)
    const dataTransfer = dragData()
    // A bar of three days, held over its middle one: the 12th.
    drag(target, 'dragstart', { x: GUTTER_LEFT + (WEEK_WIDTH / 7) * 1.5 }, dataTransfer)
    drag(row, 'dragover', { x: GUTTER_LEFT + (WEEK_WIDTH / 7) * 4.5 }, dataTransfer)
    drag(row, 'drop', { x: GUTTER_LEFT + (WEEK_WIDTH / 7) * 4.5 }, dataTransfer)
    expect(onMove).toHaveBeenCalledExactlyOnceWith(bar, { date: '2026-11-12', minute: null })
  })

  it('moves a box to the quarter hour under the pointer, on the day it is dropped on', () => {
    const onMove = vi.fn()
    const box = timedEvent(11, '09:00', '10:00')
    const { container } = renderWithI18n(<TimeHarness events={[box]} onMove={onMove} onResize={vi.fn()} />)
    const target = chip(/Event 11/)
    // Held 30 minutes below its start: the pointer is halfway down an hour-long box.
    target.getBoundingClientRect = rect(100, 60, GUTTER_LEFT, HEADER_TOP)
    const canvas = dayCanvas(container, '2026-11-12')
    const dataTransfer = dragData()
    drag(target, 'dragstart', { y: HEADER_TOP + 30 }, dataTransfer)
    // 440 of 960 pixels is 11:00, less the 30 minutes held: 10:30.
    fireEvent.dragOver(canvas, { dataTransfer, clientY: HEADER_TOP + 440 })
    drag(canvas, 'drop', { y: HEADER_TOP + 440 }, dataTransfer)
    expect(onMove).toHaveBeenCalledExactlyOnceWith(box, { date: '2026-11-12', minute: 630 })
  })

  it('resizes a box to the quarter hour under the pointer', () => {
    const onResize = vi.fn()
    const type = objectType('sp_1', 'task', 'Task')
    const box = timedEvent(11, '09:00', '10:00', { type: type.key })
    const { container } = renderWithI18n(
      <TimeHarness events={[box]} onMove={vi.fn()} onResize={onResize} typesByKey={new Map([[type.key, type]])} />,
    )
    const target = chip(/Event 11/)
    const handle = target.querySelector<HTMLElement>('.cursor-ns-resize')
    if (!handle) throw new Error('No resize handle on the box')
    const canvas = dayCanvas(container, '2026-11-11')
    const dataTransfer = dragData()
    drag(handle, 'dragstart', {}, dataTransfer)
    // 12:00 is 480 of 960 pixels down.
    drag(canvas, 'dragover', { y: HEADER_TOP + 480 }, dataTransfer)
    drag(canvas, 'drop', { y: HEADER_TOP + 480 }, dataTransfer)
    expect(onResize).toHaveBeenCalledExactlyOnceWith(box, { date: '2026-11-11', minute: 720 })
  })

  it('previews where a box lands in the column under the pointer, until the drag ends', () => {
    const box = timedEvent(11, '09:00', '10:00')
    const { container } = renderWithI18n(<TimeHarness events={[box]} onMove={vi.fn()} onResize={vi.fn()} />)
    const target = chip(/Event 11/)
    target.getBoundingClientRect = rect(100, 60, GUTTER_LEFT, HEADER_TOP)
    const canvas = dayCanvas(container, '2026-11-12')
    const preview = (): HTMLElement | null => canvas.querySelector('button[aria-hidden]')
    const dataTransfer = dragData()
    drag(target, 'dragstart', { y: HEADER_TOP + 30 }, dataTransfer)
    drag(canvas, 'dragover', { y: HEADER_TOP + 440 }, dataTransfer)
    // 10:30 to 11:30.
    expect(preview()?.style.getPropertyValue('--start-minute')).toBe('630')
    expect(preview()?.style.getPropertyValue('--end-minute')).toBe('690')
    drag(target, 'dragend', {}, dataTransfer)
    expect(preview()).toBeNull()
  })

  it('asks for no edit when the drop leaves the object where it was', () => {
    const onMove = vi.fn()
    const onResize = vi.fn()
    const box = timedEvent(11, '09:00', '10:00')
    const { container } = renderWithI18n(<TimeHarness events={[box]} onMove={onMove} onResize={onResize} />)
    const target = chip(/Event 11/)
    target.getBoundingClientRect = rect(100, 60, GUTTER_LEFT, HEADER_TOP)
    const canvas = dayCanvas(container, '2026-11-11')
    const dataTransfer = dragData()
    drag(target, 'dragstart', { y: HEADER_TOP + 30 }, dataTransfer)
    // 09:00 is 380 of 960 pixels down, less the 30 minutes held: back where it started.
    drag(canvas, 'drop', { y: HEADER_TOP + 380 }, dataTransfer)
    expect(onMove).not.toHaveBeenCalled()
    expect(onResize).not.toHaveBeenCalled()
  })

  it('asks for no edit when a bar is dropped on its own day', () => {
    const onMove = vi.fn()
    renderWithI18n(<MonthHarness events={[monthEvent(12)]} onMove={onMove} onResize={vi.fn()} />)
    const bar = chip('Event 12')
    bar.getBoundingClientRect = rect(WEEK_WIDTH / 7, 20)
    const dataTransfer = dragData()
    drag(bar, 'dragstart', { x: 50 }, dataTransfer)
    drag(monthCell(12), 'drop', {}, dataTransfer)
    expect(onMove).not.toHaveBeenCalled()
  })

  it('asks for no edit when the drag is cancelled over another day', () => {
    const onMove = vi.fn()
    renderWithI18n(<MonthHarness events={[monthEvent(12)]} onMove={onMove} onResize={vi.fn()} />)
    const bar = chip('Event 12')
    bar.getBoundingClientRect = rect(WEEK_WIDTH / 7, 20)
    const dataTransfer = dragData()
    drag(bar, 'dragstart', { x: 50 }, dataTransfer)
    // The 15th takes the drag, then the browser sends dragend with no drop.
    expect(drag(monthCell(15), 'dragover', {}, dataTransfer)).toBe(false)
    drag(bar, 'dragend', {}, dataTransfer)
    drag(monthCell(15), 'drop', {}, dataTransfer)
    expect(onMove).not.toHaveBeenCalled()
  })

  it('asks for no edit when a bar is dropped where the hour grid takes only boxes', () => {
    const onMove = vi.fn()
    const { container } = renderWithI18n(<TimeHarness events={[monthEvent(11)]} onMove={onMove} onResize={vi.fn()} />)
    const bar = chip('Event 11')
    bar.getBoundingClientRect = rect(WEEK_WIDTH / 7, 20)
    const canvas = dayCanvas(container, '2026-11-12')
    const dataTransfer = dragData()
    drag(bar, 'dragstart', { x: 50 }, dataTransfer)
    // The hour grid takes boxes only: it does not cancel the dragover of a bar.
    expect(drag(canvas, 'dragover', { y: HEADER_TOP + 480 }, dataTransfer)).toBe(true)
    drag(canvas, 'drop', { y: HEADER_TOP + 480 }, dataTransfer)
    expect(onMove).not.toHaveBeenCalled()
  })

  it('offers no drag for a feed event, and none where objects cannot be moved', () => {
    const { unmount } = renderWithI18n(
      <MonthHarness
        events={[monthEvent(12, { feed: { url: 'https://example.com/a.ics' } as CalendarEvent['feed'] })]}
        onMove={vi.fn()}
        onResize={vi.fn()}
      />,
    )
    expect(chip('Event 12')).toHaveAttribute('draggable', 'false')
    unmount()

    renderWithI18n(
      <MonthGrid
        cells={buildMonthGrid(MONTH.year, MONTH.month, 0)}
        events={[monthEvent(12)]}
        typesByKey={new Map()}
        today={isoDate(MONTH.year, MONTH.month, 3)}
        showWeekNumbers={false}
        weekStart={0}
        selectedDate={null}
        focusedDay={10}
        onFocusDay={() => {}}
        onSelectDay={() => {}}
        onOpenEvent={() => {}}
        onCreate={() => {}}
        drag={null}
      />,
    )
    expect(chip('Event 12')).toHaveAttribute('draggable', 'false')
  })

  it('offers no drag in the week and day views either', () => {
    const feed = { url: 'https://example.com/a.ics' } as CalendarEvent['feed']
    const { unmount } = renderWithI18n(
      <TimeHarness
        events={[timedEvent(11, '09:00', '10:00', { feed }), monthEvent(11, { feed })]}
        onMove={vi.fn()}
        onResize={vi.fn()}
      />,
    )
    // The band bar and the timed box each carry their own guard.
    for (const bar of screen.getAllByRole('button', { name: /Event 11/ })) {
      expect(bar).toHaveAttribute('draggable', 'false')
    }
    unmount()

    renderWithI18n(
      <TimeHarness
        events={[timedEvent(11, '09:00', '10:00')]}
        onMove={vi.fn()}
        onResize={vi.fn()}
        dragEnabled={false}
      />,
    )
    expect(chip(/Event 11/)).toHaveAttribute('draggable', 'false')
  })
})
