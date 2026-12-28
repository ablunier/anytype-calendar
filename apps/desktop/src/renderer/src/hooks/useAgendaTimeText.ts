import type { AgendaTime } from '@renderer/lib/agenda'
import { agendaTimeText } from '@renderer/lib/agenda-text'
import { formatTime } from '@renderer/lib/calendar'
import { useTranslation } from 'react-i18next'
import { useTimeFormatValue } from './TimeFormatContext'

/** Undefined for an all-day row, which `EventRow` words itself. */
export function useAgendaTimeText(): (time: AgendaTime) => string | undefined {
  const { t, i18n } = useTranslation()
  const timeFormat = useTimeFormatValue()
  return (time) =>
    time.kind === 'all-day' ? undefined : agendaTimeText(t, time, (hhmm) => formatTime(hhmm, timeFormat, i18n.language))
}
