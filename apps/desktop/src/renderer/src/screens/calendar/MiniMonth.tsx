import { IconButton } from '@renderer/components/ui'
import {
  addDays,
  buildMonthGrid,
  isoDate,
  isoWeekNumber,
  longDate,
  monthLabel,
  weekdaysFrom,
} from '@renderer/lib/calendar'
import { shiftSpan } from '@renderer/lib/events'
import type { CalendarMonth } from '@renderer/types'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

export interface MiniMonthProps {
  label: string
  /** `YYYY-MM-DD`: the month shown is this day's, again whenever it changes. */
  opensOn: string
  /** The days marked as chosen, `YYYY-MM-DD`, both included. */
  marked: { first: string; last: string }
  /** `YYYY-MM-DD`. */
  today: string
  weekStart: number
  showWeekNumbers: boolean
  /** `YYYY-MM-DD`; the days before it cannot be picked. */
  min?: string
  /** `date` is `YYYY-MM-DD`. */
  onSelectDate: (date: string) => void
}

/**
 * One month to pick a day from: the sidebar's, to get around by, and a date field's. Its
 * arrows step through months on their own, and it goes back to the month of `opensOn` when
 * that changes. It is not keyed for that, so a day just picked keeps focus. It marks no day
 * that holds objects, which would mean reading months that are not on screen.
 */
export function MiniMonth({
  label,
  opensOn,
  marked: { first, last },
  today,
  weekStart,
  showWeekNumbers,
  min,
  onSelectDate,
}: MiniMonthProps): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const [shown, setShown] = useState<CalendarMonth>(() => monthOfDate(opensOn))
  const [lastFocusedDay, setLastFocusedDay] = useState<string | null>(null)
  const [shownFor, setShownFor] = useState(opensOn)
  if (opensOn !== shownFor) {
    setShownFor(opensOn)
    setShown(monthOfDate(opensOn))
    // A day just picked is among the chosen ones, so it keeps the tab stop.
    if (lastFocusedDay !== null && (lastFocusedDay < first || lastFocusedDay > last)) setLastFocusedDay(null)
  }

  const table = useRef<HTMLTableElement>(null)
  const refocus = useRef(false)

  useEffect(() => {
    if (!refocus.current) return
    refocus.current = false
    table.current?.querySelector<HTMLElement>(`[data-date="${lastFocusedDay}"]`)?.focus()
  }, [lastFocusedDay])

  const cells = buildMonthGrid(shown.year, shown.month, weekStart)
  const weeks = chunkWeeks(cells)
  const enabled = cells.filter((cell) => min === undefined || cell.date >= min)
  const ofMonth = enabled.filter((cell) => !cell.outside)
  // A day picked in a neighbouring month can stay on screen as one of this month's outside days.
  const tabStop =
    enabled.find((cell) => cell.date === lastFocusedDay)?.date ??
    [first, today].find((date) => ofMonth.some((cell) => cell.date === date)) ??
    (ofMonth[0] ?? enabled[0])?.date
  const step = (delta: number): void => {
    const next = shiftSpan({ kind: 'month', ...shown }, delta)
    if (next.kind !== 'month') return
    setShown({ year: next.year, month: next.month })
    setLastFocusedDay(null)
  }

  const handleKeyDown = (event: React.KeyboardEvent, from: string): void => {
    const target = dayMovedTo(event.key, from)
    if (target === null) return
    event.preventDefault()
    const to = min !== undefined && target < min ? min : target
    if (to === from) return
    refocus.current = true
    setLastFocusedDay(to)
    setShown(monthOfDate(to))
  }

  return (
    <section aria-label={label} className="flex shrink-0 flex-col gap-8">
      <div className="flex items-center justify-between">
        <h2 className="type-ui text-small text-ink-primary">{monthLabel(shown.year, shown.month, i18n.language)}</h2>
        <div className="flex items-center gap-2">
          <IconButton size="sm" icon="chevron-left" label={t('calendar.nav.prev.month')} onClick={() => step(-1)} />
          <IconButton size="sm" icon="chevron-right" label={t('calendar.nav.next.month')} onClick={() => step(1)} />
        </div>
      </div>

      <table
        ref={table}
        // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: ARIA in HTML allows role="grid" on a table, as the APG's date pickers use it.
        role="grid"
        aria-label={monthLabel(shown.year, shown.month, i18n.language)}
        className="flex flex-col"
      >
        <thead className="block">
          <tr className={['grid grid-cols-7', showWeekNumbers ? 'ml-24' : ''].join(' ')}>
            {weekdaysFrom(weekStart, i18n.language).map((weekday) => (
              <th
                key={weekday}
                scope="col"
                aria-label={weekday}
                className="py-4 text-center type-overline text-micro text-ink-tertiary"
              >
                {weekday.slice(0, 2)}
              </th>
            ))}
          </tr>
        </thead>

        <tbody className="flex flex-col">
          {weeks.map((week) => (
            <tr key={week[0]?.date} className={['relative grid grid-cols-7', showWeekNumbers ? 'ml-24' : ''].join(' ')}>
              {showWeekNumbers ? (
                <td
                  aria-hidden
                  className="absolute top-0 right-full flex h-24 w-24 items-center justify-center type-numeral text-micro text-ink-tertiary"
                >
                  {isoWeekNumber(week[(10 - weekStart) % 7]?.date ?? '')}
                </td>
              ) : null}
              {week.map(({ date, day, outside }) => {
                const isToday = date === today
                const inSpan = first <= date && date <= last
                const disabled = min !== undefined && date < min
                return (
                  // biome-ignore lint/a11y/useFocusableInteractive: focus goes to the button the cell holds.
                  <td
                    key={date}
                    // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: ARIA in HTML allows gridcell on a td of a role="grid" table.
                    role="gridcell"
                    aria-selected={inSpan}
                  >
                    <button
                      type="button"
                      aria-label={longDate(date, i18n.language)}
                      aria-current={isToday ? 'date' : undefined}
                      tabIndex={date === tabStop ? 0 : -1}
                      data-date={date}
                      onFocus={() => setLastFocusedDay(date)}
                      onKeyDown={(event) => handleKeyDown(event, date)}
                      disabled={disabled}
                      onClick={() => onSelectDate(date)}
                      className={[
                        'block h-24 w-full border-0 type-numeral text-micro transition duration-fast ease-standard',
                        disabled
                          ? 'cursor-not-allowed bg-transparent text-ink-muted opacity-50'
                          : isToday
                            ? 'bg-today-ink text-stone-000'
                            : inSpan
                              ? 'bg-surface-sunken text-ink-primary hover:bg-surface-active'
                              : [
                                  'bg-transparent hover:bg-surface-hover',
                                  outside ? 'text-ink-muted' : 'text-ink-body',
                                ].join(' '),
                      ].join(' ')}
                    >
                      {day}
                    </button>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

/** Null for a key that moves nowhere. Home and End are the month's ends, as in the month grid. */
function dayMovedTo(key: string, from: string): string | null {
  const { year, month } = monthOfDate(from)
  switch (key) {
    case 'ArrowRight':
      return addDays(from, 1)
    case 'ArrowLeft':
      return addDays(from, -1)
    case 'ArrowDown':
      return addDays(from, 7)
    case 'ArrowUp':
      return addDays(from, -7)
    case 'Home':
      return isoDate(year, month, 1)
    case 'End':
      return isoDate(year, month, new Date(year, month + 1, 0).getDate())
    default:
      return null
  }
}

function monthOfDate(date: string): CalendarMonth {
  const [year, month = 1] = date.split('-').map(Number)
  return { year, month: month - 1 }
}

function chunkWeeks<T>(cells: T[]): T[][] {
  const weeks: T[][] = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  return weeks
}
