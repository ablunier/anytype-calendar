import { IconButton } from '@renderer/components/ui'
import { addDays, buildMonthGrid, isoWeekNumber, longDate, monthLabel, weekdaysFrom } from '@renderer/lib/calendar'
import { shiftSpan, spanDays } from '@renderer/lib/events'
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

interface MiniMonthView {
  shown: CalendarMonth
  /** `YYYY-MM-DD`. */
  lastFocusedDay: string | null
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
  // Sorts before every date.
  min = '',
  onSelectDate,
}: MiniMonthProps): React.JSX.Element {
  const { t, i18n } = useTranslation()
  // One state, so that no change of month can forget to say which day keeps the tab stop.
  const [{ shown, lastFocusedDay }, setView] = useState<MiniMonthView>(() => ({
    shown: monthOfDate(opensOn),
    lastFocusedDay: null,
  }))
  const [shownFor, setShownFor] = useState(opensOn)
  if (opensOn !== shownFor) {
    setShownFor(opensOn)
    // A day just picked is among the chosen ones, so it keeps the tab stop.
    const isChosen = lastFocusedDay !== null && first <= lastFocusedDay && lastFocusedDay <= last
    setView({ shown: monthOfDate(opensOn), lastFocusedDay: isChosen ? lastFocusedDay : null })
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
  const enabled = cells.filter((cell) => cell.date >= min)
  const ofMonth = enabled.filter((cell) => !cell.outside)
  // A day picked in a neighbouring month can stay on screen as one of this month's outside days.
  const tabStop =
    enabled.find((cell) => cell.date === lastFocusedDay) ??
    ofMonth.find((cell) => cell.date === first) ??
    ofMonth.find((cell) => cell.date === today) ??
    ofMonth[0] ??
    enabled[0]
  const step = (delta: number): void => {
    const next = shiftSpan({ kind: 'month', ...shown }, delta)
    if (next.kind !== 'month') return
    setView({ shown: { year: next.year, month: next.month }, lastFocusedDay: null })
  }

  const handleKeyDown = (event: React.KeyboardEvent, from: string): void => {
    const target = dayMovedTo(event.key, from)
    if (target === null) return
    event.preventDefault()
    const to = target < min ? min : target
    // Flagged only for a move that happens: a flag left up would take focus on a later change.
    if (to === from) return
    refocus.current = true
    setView({ shown: monthOfDate(to), lastFocusedDay: to })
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
                const disabled = date < min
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
                      tabIndex={date === tabStop?.date ? 0 : -1}
                      data-date={date}
                      onFocus={() => setView((view) => ({ ...view, lastFocusedDay: date }))}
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
      return spanDays({ kind: 'month', ...monthOfDate(from) }).first
    case 'End':
      return spanDays({ kind: 'month', ...monthOfDate(from) }).last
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
