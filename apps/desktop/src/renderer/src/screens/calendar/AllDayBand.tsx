import { dayLabel, eventHue } from '@renderer/lib/calendar'
import { layOutWeek } from '@renderer/lib/month-layout'
import type { CalendarEvent, CalendarSource, DayColumn } from '@renderer/types'
import { type CSSProperties, type MouseEvent, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { EventChip } from './EventChip'
import { type CalendarDrag, grabbedDate } from './useCalendarDrag'

const COLLAPSED_LANES = 4

export interface AllDayBandProps {
  days: DayColumn[]
  /** Per day, in the same order: what `splitDayEvents` sent to the band. */
  eventsByDay: CalendarEvent[][]
  typesByKey: Map<string, CalendarSource>
  onOpenEvent: (event: CalendarEvent, date: string) => void
  /** Null where objects cannot be moved. */
  drag: CalendarDrag | null
  onCreate: (date: string) => void
  expanded: boolean
  /** Must be applied by the time it returns: focus then moves to the control that replaces the one used. */
  onExpandedChange: (expanded: boolean) => void
}

/**
 * The strip above the hour grid: objects with no time of day, and ranges that cross midnight,
 * drawn as one bar across the days they cover. It reuses the month grid's own lane packing —
 * the same problem, one row of it. Its bars move by whole days, as the month's do.
 */
export function AllDayBand({
  days,
  eventsByDay,
  typesByKey,
  onOpenEvent,
  drag,
  onCreate,
  expanded,
  onExpandedChange,
}: AllDayBandProps): React.JSX.Element {
  const { t, i18n } = useTranslation()
  // One bar per object, so an object covering several of these days is laid out once.
  const events = [...new Map(eventsByDay.flat().map((event) => [event.id, event])).values()]
  const fullLayout = layOutWeek(events, days, Number.POSITIVE_INFINITY)
  // One lane over is drawn too: the row of "+N more" would take the room of the bar it hides.
  const crowded = fullLayout.lanes > COLLAPSED_LANES + 1
  const layout = crowded && !expanded ? layOutWeek(events, days, COLLAPSED_LANES) : fullLayout

  const showLess = useRef<HTMLButtonElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  // Expanding draws a bar, or the empty day, where the button was: the rest of a double-click on it
  // would open the one or create on the other.
  const pressedMore = useRef(false)
  const dropRestOfDoubleClick = (press: MouseEvent): void => {
    if (press.detail <= 1) pressedMore.current = false
    else if (pressedMore.current) {
      press.preventDefault()
      press.stopPropagation()
    }
  }
  const expand = (): void => {
    pressedMore.current = true
    onExpandedChange(true)
    // The gutter is level with the top of the band, which is already in view.
    showLess.current?.focus({ preventScroll: true })
  }
  const collapse = (): void => {
    onExpandedChange(false)
    grid.current?.querySelector<HTMLElement>('[aria-expanded="false"]')?.focus({ preventScroll: true })
  }

  return (
    <div className="flex shrink-0 border-b border-grid-line-strong bg-surface-card">
      <div className="flex w-hour-gutter shrink-0 flex-col items-end gap-4 pt-6 pr-6 text-right type-caption text-micro">
        <span className="text-ink-muted">{t('calendar.allDay')}</span>
        {expanded ? (
          <button
            ref={showLess}
            type="button"
            aria-expanded
            onClick={collapse}
            className="text-right text-ink-tertiary hover:text-ink-primary"
          >
            {t('calendar.allDayBand.showLess')}
          </button>
        ) : null}
      </div>
      <div
        ref={grid}
        className="grid-days relative grid min-w-0 flex-1 py-2"
        style={{ '--days': days.length } as CSSProperties}
        onMouseDownCapture={dropRestOfDoubleClick}
        onClickCapture={dropRestOfDoubleClick}
        onDoubleClickCapture={dropRestOfDoubleClick}
        {...drag?.rowTarget(days.map((day) => day.date))}
      >
        {days.map((day, index) => {
          const hidden = layout.hidden[index] ?? 0
          return (
            <div
              key={day.date}
              className={[
                'flex min-w-0 flex-col',
                index === 0 ? '' : 'border-l border-grid-line',
                drag?.overDate === day.date ? 'bg-surface-accent-soft' : '',
              ].join(' ')}
            >
              {/* Hidden because it holds nothing to read: it is the pointer's target behind the
                  bars, to double-click or drop on. */}
              <div aria-hidden onDoubleClick={() => onCreate(day.date)} className="min-h-20 flex-1">
                {/* Reserves the row's height: the bars themselves are out of the flow. */}
                <div className="lane-stack" style={{ '--lanes': layout.lanes } as CSSProperties} />
              </div>
              {hidden > 0 ? (
                <button
                  type="button"
                  aria-expanded={false}
                  onClick={expand}
                  aria-label={t('calendar.allDayBand.moreOn', {
                    count: hidden,
                    day: dayLabel(day.date, i18n.language),
                  })}
                  className="truncate px-6 text-left type-caption text-micro text-ink-tertiary hover:text-ink-primary"
                >
                  {t('calendar.dayCell.hiddenMore', { count: hidden })}
                </button>
              ) : null}
            </div>
          )
        })}
        {layout.segments.map((segment) => {
          const type = typesByKey.get(segment.event.type)
          return (
            <EventChip
              key={segment.event.id}
              segment={segment}
              title={segment.event.title || t('common.untitled')}
              category={eventHue(segment.event, type)}
              allDay={segment.event.allDay}
              time={segment.continuesBefore ? undefined : segment.event.time}
              {...(segment.event.done === undefined ? {} : { done: segment.event.done })}
              lifted={drag?.draggingId === segment.event.id}
              {...(drag && !segment.event.feed
                ? {
                    onDragStart: (event: React.DragEvent) =>
                      drag.start(
                        {
                          kind: 'move',
                          event: segment.event,
                          grab: {
                            at: 'day',
                            date: grabbedDate(event, days[segment.column]?.date ?? '', segment.span),
                          },
                        },
                        event,
                      ),
                    onDragEnd: drag.end,
                  }
                : {})}
              onClick={() => onOpenEvent(segment.event, days[segment.column]?.date ?? days[0]?.date ?? '')}
            />
          )
        })}
      </div>
    </div>
  )
}
