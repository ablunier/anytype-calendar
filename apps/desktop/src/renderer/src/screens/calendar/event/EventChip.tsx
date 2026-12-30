import { catBg, catBgSoft, catText } from '@renderer/components/ui'
import { formatTime } from '@renderer/dates/dates'
import { type CalendarDrag, grabbedDate } from '@renderer/screens/calendar/drag/useCalendarDrag'
import { useTimeFormatValue } from '@renderer/screens/calendar/TimeFormatContext'
import type { CalendarSource } from '@renderer/types'
import type { CSSProperties, DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { drawnEvent } from './drawn-event-text'
import type { EventSegment } from './month-layout'

export interface EventChipProps {
  segment: EventSegment
  source: CalendarSource | undefined
  /** `YYYY-MM-DD` of the day in the column the segment starts on. */
  date: string
  /** Null where objects cannot be moved. */
  drag: CalendarDrag | null
  onClick: () => void
}

/**
 * The bar of the month grid and the all-day band, dragged by the day. A real <button>, not the
 * design's role="button" div, so it is tabbable and fires on Enter and Space. Stops
 * propagation so opening an event does not also select the day.
 *
 * It is positioned over its week row, which is what lets it run past the day it sits in. A
 * side the range continues past is squared off and runs flush into the column's edge; a side
 * where the range really starts or ends keeps the chip radius and its inset.
 */
export function EventChip({ segment, source, date, drag, onClick }: EventChipProps): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const timeFormat = useTimeFormatValue()
  const { event, column, span, lane, continuesBefore, continuesAfter } = segment
  const { key, name, hue, movable } = drawnEvent(t, event, source)
  const { allDay, done = false } = event
  const time = continuesBefore ? undefined : event.time
  /* Being dragged: drawn faint, so the day it lands on shows through. */
  const lifted = drag?.draggingKey === key
  const onDragStart =
    drag && movable
      ? (dragging: DragEvent) =>
          drag.start({ kind: 'move', event, grab: { at: 'day', date: grabbedDate(dragging, date, span) } }, dragging)
      : undefined

  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation()
        onClick()
      }}
      // A double-click on a bar is two clicks on it, not a double-click on the day to create.
      onDoubleClick={(event) => event.stopPropagation()}
      draggable={onDragStart !== undefined}
      onDragStart={onDragStart}
      onDragEnd={onDragStart ? drag?.end : undefined}
      style={{ '--column': column, '--span': span, '--lane': lane } as CSSProperties}
      className={[
        'event-span flex min-h-20 items-center gap-6 border border-transparent px-6 py-2',
        'text-left transition-shadow duration-fast ease-standard hover:shadow-1',
        continuesBefore ? 'event-span-open-start' : 'rounded-l-chip',
        continuesAfter ? 'event-span-open-end' : 'rounded-r-chip',
        allDay ? `${catBg[hue]} text-stone-000` : `${catBgSoft[hue]} ${catText[hue]}`,
        lifted ? 'opacity-40' : done ? 'opacity-55' : '',
        onDragStart ? 'cursor-grab' : '',
      ].join(' ')}
    >
      {!allDay ? <span aria-hidden className={['size-5 shrink-0 rounded-pill', catBg[hue]].join(' ')} /> : null}
      {time ? (
        <span className="font-mono text-micro tracking-mono opacity-85">
          {formatTime(time, timeFormat, i18n.language)}
        </span>
      ) : null}
      <span className={['min-w-0 flex-1 truncate type-ui text-tiny', done ? 'line-through' : ''].join(' ')}>
        {name}
      </span>
    </button>
  )
}
