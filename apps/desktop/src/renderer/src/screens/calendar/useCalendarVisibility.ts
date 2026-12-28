import { usePendingPushedState } from '@renderer/hooks/usePendingPushedState'
import type { CalendarVisibilitySnapshot } from '@shared/ipc'

const SHOWING_EVERYTHING: CalendarVisibilitySnapshot = { hidden: [], collapsed: false, collapsedSpaces: [] }

export function useCalendarVisibility(): [
  CalendarVisibilitySnapshot,
  (change: (current: CalendarVisibilitySnapshot) => CalendarVisibilitySnapshot) => void,
] {
  return usePendingPushedState(
    window.api.calendarVisibility,
    () => SHOWING_EVERYTHING,
    (next) => window.api.calendarVisibility.save(next),
  )
}
