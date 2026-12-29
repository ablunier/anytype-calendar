import { DEFAULT_AGENDA_DAYS } from '@anytype-calendar/events/domain'
import type { CalendarView } from '@renderer/types'
import type { AgendaDaysSnapshot, LanguageSnapshot, TimeFormatSnapshot } from '@shared/ipc'
import { usePendingPushedState } from './usePendingPushedState'
import type { PushedSource } from './usePushedState'

export interface PreferenceSource<T> extends PushedSource<T> {
  save(value: T): Promise<void>
}

export interface Preference<T> {
  value: T
  save(value: T): void
}

export function usePreference<T>(source: PreferenceSource<T>, fallback: T): Preference<T> {
  const [value, change] = usePendingPushedState<T>(
    source,
    () => fallback,
    (next) => source.save(next),
  )
  return { value, save: (next) => change(() => next) }
}

/** What Settings offers, but the theme and the sidebar's visibility, which are changed from the calendar. */
export interface Preferences {
  /** Null follows the OS language. */
  language: Preference<LanguageSnapshot>
  weekNumbers: Preference<boolean>
  /** Monday is 0, Sunday 6. */
  weekStart: Preference<number>
  timeFormat: Preference<TimeFormatSnapshot>
  /** The view a launch opens on; what is drawn now is the shown span's own kind. */
  calendarView: Preference<CalendarView>
  /** The length of an agenda opened from now; the one on screen carries its own. */
  agendaDays: Preference<AgendaDaysSnapshot>
}

export function usePreferences(): Preferences {
  return {
    language: usePreference(window.api.language, null),
    weekNumbers: usePreference(window.api.weekNumbers, false),
    weekStart: usePreference(window.api.weekStart, 0),
    timeFormat: usePreference(window.api.timeFormat, '24h'),
    calendarView: usePreference(window.api.calendarView, 'month'),
    agendaDays: usePreference(window.api.agendaDays, DEFAULT_AGENDA_DAYS),
  }
}
