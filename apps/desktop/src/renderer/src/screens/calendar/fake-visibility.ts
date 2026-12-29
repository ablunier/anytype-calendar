import { vi } from 'vitest'
import { type CalendarVisibility, hiddenAnswers } from './useCalendarVisibility'

/** Answers for the `hidden` keys, with the sidebar open and no space folded. Its intents only record their calls. */
export function fakeVisibility(hidden: string[] = []): CalendarVisibility {
  return {
    ...hiddenAnswers(hidden),
    sidebarCollapsed: false,
    isFolded: () => false,
    toggle: vi.fn(),
    showAll: vi.fn(),
    toggleFolded: vi.fn(),
    toggleSidebar: vi.fn(),
  }
}
