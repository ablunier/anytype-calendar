import { chunkWeeks, isWeekendColumn, weekdaysFrom, weekNumberOf } from '@renderer/dates/dates'
import { useDoubleClickSlot } from '@renderer/screens/calendar/create/useDoubleClickSlot'
import type { CalendarDrag } from '@renderer/screens/calendar/drag/useCalendarDrag'
import { layOutStretchedWeek } from '@renderer/screens/calendar/event/month-layout'
import type { CalendarEvent, CalendarSource, MonthCell } from '@renderer/types'
import { useEffect, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { MonthDayCell } from './MonthDayCell'

export interface MonthGridProps {
  cells: MonthCell[]
  events: CalendarEvent[]
  typesByKey: Map<string, CalendarSource>
  /** `YYYY-MM-DD`. */
  today: string
  showWeekNumbers: boolean
  /** Monday is 0, Sunday 6. */
  weekStart: number
  /** `YYYY-MM-DD`, or null when no day is selected. */
  selectedDate: string | null
  /** The day that owns the grid's single tab stop. */
  focusedDay: number
  onFocusDay: (day: number) => void
  /** `date` is `YYYY-MM-DD`. */
  onSelectDay: (date: string) => void
  /** `date` is the day whose cell the event was opened from, `YYYY-MM-DD`. */
  onOpenEvent: (event: CalendarEvent, date: string) => void
  /** The screen's drags. Null where objects cannot be moved. */
  drag: CalendarDrag | null
  /** Asks for a new object on the day, `YYYY-MM-DD`. */
  onCreate: (date: string) => void
}

/**
 * One role="grid" table wrapping a header row of column headers and a row per week, which is
 * the structure assistive tech expects — the design renders the weekday strip as a separate
 * bar outside the grid, where it would not be announced as the columns' headers.
 *
 * Roving tabindex: exactly one cell is tabbable and the arrow keys move between them, so a
 * keyboard user crosses the month without tabbing through every chip on the way.
 *
 * A range is drawn as one bar per week, cut only at the week's edges: a month is read with a
 * week of slack either side, so the days a row borrows from the adjacent months carry their
 * objects too, dimmed but drawn. Each bar is a child of the cell
 * its week's segment starts in, which keeps the grid's rows and cells intact, and is
 * positioned against the week row, whose seven equal columns it needs to span. That is why
 * the week numbers sit beside the row, in a gutter of their own, and not in a column of it:
 * the row is inset by the gutter, and its number is placed out into it.
 *
 * A bar is moved by dragging it onto another day, whole days at a time; a timed object keeps
 * its time of day. The day of the bar it is held by is the one that lands where it is dropped.
 * A bar's edges are pulled the same way, the grid drawing where they would land. Each week row
 * takes the drop, reading the day from where the pointer is across it, since a bar lies over
 * the cells of days other than the one it is a child of.
 */
export function MonthGrid({
  cells,
  events,
  typesByKey,
  today,
  showWeekNumbers,
  weekStart,
  selectedDate,
  focusedDay,
  onFocusDay,
  onSelectDay,
  onOpenEvent,
  drag,
  onCreate,
}: MonthGridProps): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const gridRef = useRef<HTMLTableElement>(null)
  const shouldRefocus = useRef(false)
  const doubleClick = useDoubleClickSlot(onCreate)

  const stretched = drag?.stretched ?? null
  const weeks = useMemo(() => {
    const chunks = chunkWeeks(cells)
    return chunks.map((week) => ({ week, layout: layOutStretchedWeek(events, week, stretched) }))
  }, [cells, events, stretched])

  useEffect(() => {
    if (!shouldRefocus.current) return
    shouldRefocus.current = false
    gridRef.current?.querySelector<HTMLElement>(`[data-day="${focusedDay}"]`)?.focus()
  }, [focusedDay])

  const lastDay = cells.filter((cell) => !cell.outside).length

  const moveFocus = (delta: number): void => {
    const target = Math.min(Math.max(focusedDay + delta, 1), lastDay)
    // Flagged only for a move that happens: a flag left up would take focus on a later span change.
    if (target === focusedDay) return
    shouldRefocus.current = true
    onFocusDay(target)
  }

  const handleKeyDown = (event: React.KeyboardEvent, date: string): void => {
    switch (event.key) {
      case 'ArrowRight':
        moveFocus(1)
        break
      case 'ArrowLeft':
        moveFocus(-1)
        break
      case 'ArrowDown':
        moveFocus(7)
        break
      case 'ArrowUp':
        moveFocus(-7)
        break
      case 'Home':
        moveFocus(1 - focusedDay)
        break
      case 'End':
        moveFocus(lastDay - focusedDay)
        break
      case 'Enter':
      case ' ':
        // Bubbled from an Event's button: preventDefault would cancel its activation.
        if (event.target !== event.currentTarget) return
        onSelectDay(date)
        break
      default:
        return
    }
    event.preventDefault()
  }

  return (
    <table
      ref={gridRef}
      // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: ARIA in HTML allows role="grid" on a table, as the APG's data grids use it.
      role="grid"
      aria-label={t('calendar.grid.month')}
      className="flex min-h-0 flex-1 flex-col"
    >
      <thead className="block border-b border-grid-line-strong bg-surface-card">
        <tr className={['grid grid-week', showWeekNumbers ? 'week-number-inset' : ''].join(' ')}>
          {weekdaysFrom(weekStart, i18n.language).map((weekday, index) => (
            <th
              key={weekday}
              scope="col"
              className={[
                'px-8 py-6 text-start type-overline text-micro',
                isWeekendColumn(weekStart, index) ? 'text-ink-tertiary' : 'text-ink-secondary',
              ].join(' ')}
            >
              {weekday}
            </th>
          ))}
        </tr>
      </thead>

      <tbody className="flex flex-1 flex-col overflow-auto border-l border-grid-line">
        {weeks.map(({ week, layout }) => (
          <tr
            key={week[0]?.date}
            {...drag?.rowTarget(week.map((cell) => cell.date))}
            className={['relative grid flex-1 grid-week', showWeekNumbers ? 'week-number-inset' : ''].join(' ')}
          >
            {showWeekNumbers ? (
              <td
                aria-hidden
                className="week-number-gutter absolute inset-y-0 right-full px-4 py-6 text-center type-numeral text-micro text-ink-tertiary"
              >
                {weekNumberOf(week, weekStart)}
              </td>
            ) : null}
            {week.map((cell, dayIndex) => (
              <MonthDayCell
                key={cell.date}
                cell={cell}
                segments={layout.segments.filter((segment) => segment.column === dayIndex)}
                lanes={layout.lanes}
                hidden={layout.hidden[dayIndex]}
                typesByKey={typesByKey}
                isToday={!cell.outside && cell.date === today}
                isSelected={cell.date === selectedDate}
                isWeekend={isWeekendColumn(weekStart, dayIndex)}
                tabbable={!cell.outside && cell.day === focusedDay}
                onFocus={() => onFocusDay(cell.day)}
                onClick={(click) => {
                  doubleClick.press(click, cell.date)
                  if (!cell.outside) onSelectDay(cell.date)
                }}
                onKeyDown={(event) => handleKeyDown(event, cell.date)}
                onOpenEvent={(event) => onOpenEvent(event, cell.date)}
                drag={drag}
                onCreate={() => onCreate(cell.date)}
              />
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
