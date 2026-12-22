import type { CalendarVisibilitySnapshot } from '@shared/ipc'
import { usePendingPushedState } from './usePendingPushedState'

const SHOWING_EVERYTHING: CalendarVisibilitySnapshot = { hidden: [], collapsed: false, collapsedSpaces: [] }

/** Everything shown and the sidebar open until main reports otherwise. Saves go to main, which pushes the value back. */
export function useCalendarVisibility(): [
  CalendarVisibilitySnapshot,
  (change: (current: CalendarVisibilitySnapshot) => CalendarVisibilitySnapshot) => void,
] {
  return usePendingPushedState(
    window.api.calendarVisibility,
    () => SHOWING_EVERYTHING,
    (next) => void window.api.calendarVisibility.save(next),
  )
}
