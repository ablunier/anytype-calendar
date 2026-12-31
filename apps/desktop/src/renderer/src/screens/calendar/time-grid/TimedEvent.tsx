import { catBgSoft, catBorder, catText } from '@renderer/components/ui'
import { formatTime } from '@renderer/dates/dates'
import type { CalendarDrag } from '@renderer/screens/calendar/drag/useCalendarDrag'
import { drawnEvent } from '@renderer/screens/calendar/event/drawn-event-text'
import { useTimeFormatValue } from '@renderer/screens/calendar/TimeFormatContext'
import type { CalendarSource } from '@renderer/types'
import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import type { TimedSegment } from './time-grid'

/** Under roughly half an hour there is only room for one line, so the title takes it. */
const STACKED_MINUTES = 45

export interface TimedEventProps {
  segment: TimedSegment
  source: CalendarSource | undefined
  /** `YYYY-MM-DD` of the day whose column it is drawn in. */
  date: string
  /** Null where objects cannot be moved. */
  drag: CalendarDrag | null
  /** `HH:MM`; defaults to the event's own. */
  time?: string
  /** The drag's preview of where it lands: drawn raised, and not interactive. */
  preview?: boolean
  onClick: () => void
}

/**
 * A real <button>, like EventChip, so it is tabbable and fires on Enter and Space. It is
 * placed over the day's canvas by the minutes it covers, so its height is its duration.
 * It is dragged by its body to move it, and by its bottom edge to resize it.
 */
export function TimedEvent({
  segment,
  source,
  date,
  drag,
  time,
  preview = false,
  onClick,
}: TimedEventProps): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const timeFormat = useTimeFormatValue()
  const { event, startMinute, endMinute, column, columns } = segment
  const stacked = endMinute - startMinute >= STACKED_MINUTES
  const shownTime = time ?? event.time
  const { key, name, hue, movable, resizable } = drawnEvent(t, event, source)
  const done = !preview && event.done
  /* Being dragged: drawn faint, where it was. */
  const lifted = drag?.draggingKey === key
  const drawn = { startMinute, endMinute }
  const mover = movable ? drag : null
  const dragProps = mover?.box(event, date, drawn)

  return (
    <button
      type="button"
      tabIndex={preview ? -1 : undefined}
      aria-hidden={preview || undefined}
      onClick={(clicked) => {
        clicked.stopPropagation()
        onClick()
      }}
      onDoubleClick={(clicked) => clicked.stopPropagation()}
      draggable={false}
      {...dragProps}
      style={
        {
          '--start-minute': startMinute,
          '--end-minute': endMinute,
          '--column': column,
          '--columns': columns,
        } as CSSProperties
      }
      className={[
        // The hue is carried at full strength by the left rule alone; the fill stays soft so
        // overlapping boxes remain readable.
        'time-slot overflow-hidden rounded-chip border-l-2 px-6 py-2 text-left',
        'transition-shadow duration-fast ease-standard hover:shadow-1',
        stacked ? 'flex flex-col gap-2' : 'flex items-baseline gap-6',
        catBgSoft[hue],
        catText[hue],
        catBorder[hue],
        lifted ? 'opacity-40' : done ? 'opacity-55' : '',
        preview ? 'pointer-events-none z-10 shadow-2' : '',
        dragProps ? 'cursor-grab' : '',
      ].join(' ')}
    >
      <span className="shrink-0 font-mono text-micro tracking-mono opacity-85">
        {shownTime ? formatTime(shownTime, timeFormat, i18n.language) : null}
      </span>
      <span className={['min-w-0 truncate type-ui text-tiny', done ? 'line-through' : ''].join(' ')}>{name}</span>
      {mover && resizable ? (
        <span
          aria-hidden
          className="absolute inset-x-0 bottom-0 h-6 cursor-ns-resize"
          {...mover.boxEnd(event, date, drawn)}
        />
      ) : null}
    </button>
  )
}
