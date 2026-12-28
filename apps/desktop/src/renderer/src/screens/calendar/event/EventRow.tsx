import { catBg, Icon } from '@renderer/components/ui'
import { formatTime } from '@renderer/lib/calendar'
import type { AgendaTime } from '@renderer/screens/calendar/agenda/agenda'
import { useTimeFormatValue } from '@renderer/screens/calendar/TimeFormatContext'
import type { CategoryHue } from '@renderer/types'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { agendaTimeText } from './agenda-text'

export interface EventRowProps {
  title: string
  category: CategoryHue
  time: AgendaTime
  /** Drawn after the title, e.g. which day of a range the row is. */
  note?: string
  /** A second line under the title. */
  subtitle?: ReactNode
  done?: boolean
  /** Drawn faded, e.g. an object that is already over. */
  dimmed?: boolean
  /** An event of a subscribed calendar, marked apart from Anytype's objects. */
  external?: boolean
  selected?: boolean
  onClick: () => void
}

export function EventRow({
  title,
  category,
  time,
  note,
  subtitle,
  done = false,
  dimmed = false,
  external = false,
  selected = false,
  onClick,
}: EventRowProps): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const timeFormat = useTimeFormatValue()
  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        'flex min-h-40 w-full items-center gap-10 rounded-8 px-10 py-6 text-left',
        'transition-colors duration-fast ease-standard',
        selected ? 'bg-surface-selected' : 'hover:bg-surface-hover',
        dimmed ? 'opacity-60' : '',
      ].join(' ')}
    >
      <span
        className={[
          'w-116 shrink-0 font-mono text-tiny tabular-nums',
          time.kind === 'all-day' ? 'text-ink-tertiary' : 'text-ink-secondary',
        ].join(' ')}
      >
        {agendaTimeText(t, time, (hhmm) => formatTime(hhmm, timeFormat, i18n.language))}
      </span>
      <span aria-hidden className={['size-6 shrink-0 rounded-pill', catBg[category]].join(' ')} />
      <span className="flex min-w-0 flex-1 flex-col gap-2">
        <span className="flex min-w-0 items-baseline gap-6">
          <span
            className={[
              'min-w-0 truncate type-body text-small text-ink-body',
              // A dimmed row is faded whole already.
              done ? (dimmed ? 'line-through' : 'line-through opacity-60') : '',
            ].join(' ')}
          >
            {title}
          </span>
          {note ? <span className="shrink-0 type-caption text-tiny text-ink-tertiary">{note}</span> : null}
        </span>
        {subtitle}
      </span>
      {external ? <Icon name="rss" size={12} className="shrink-0 text-ink-tertiary" /> : null}
    </button>
  )
}
