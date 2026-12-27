/* The agenda's time column as words. Shared with the day panel, so a timed range reads the same
 * in both. Pure apart from the `t` and the formatter it is given. */

import type { TFunction } from 'i18next'
import type { AgendaTime } from './agenda'

/** All-day rows are left to `EventRow`, which says so the way the day panel does. */
export type TimedAgendaTime = Exclude<AgendaTime, { kind: 'all-day' }>

export function agendaTimeText(t: TFunction, time: TimedAgendaTime, format: (hhmm: string) => string): string {
  switch (time.kind) {
    case 'until':
      return t('calendar.agenda.until', { time: format(time.end) })
    case 'at':
      return time.end === undefined ? format(time.start) : `${format(time.start)} – ${format(time.end)}`
  }
}
