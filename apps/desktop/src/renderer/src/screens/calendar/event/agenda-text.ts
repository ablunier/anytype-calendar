/* The agenda's time column as words. Shared with the day panel, so a timed range reads the same
 * in both. Pure apart from the `t` and the formatter it is given. */

import type { AgendaTime } from '@renderer/screens/calendar/agenda/agenda'
import type { TFunction } from 'i18next'

export function agendaTimeText(t: TFunction, time: AgendaTime, format: (hhmm: string) => string): string {
  // A range wraps in the column in 12-hour format, and must not leave an "AM" on its own line.
  const whole = (hhmm: string): string => format(hhmm).replaceAll(' ', '\u00a0')
  switch (time.kind) {
    case 'all-day':
      return t('calendar.eventRow.allDay')
    case 'until':
      return t('calendar.agenda.until', { time: whole(time.end) })
    case 'at':
      return time.end === undefined ? whole(time.start) : `${whole(time.start)} – ${whole(time.end)}`
  }
}
