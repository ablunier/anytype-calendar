import type { EventsSpan } from '@anytype-calendar/events/domain'
import { hiddenAnswers } from '@renderer/screens/calendar/useCalendarVisibility'
import { renderWithI18n } from '@renderer/test/render'
import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { CalendarSidebar } from './CalendarSidebar'

function renderSidebar(span: EventsSpan) {
  const onSelectDate = vi.fn()
  const sidebar = (shown: EventsSpan): React.JSX.Element => (
    <CalendarSidebar
      span={shown}
      today="2026-12-09"
      weekStart={0}
      showWeekNumbers={false}
      onSelectDate={onSelectDate}
      spaces={[]}
      sources={[]}
      feeds={[]}
      visibility={{
        ...hiddenAnswers([]),
        sidebarCollapsed: false,
        isFolded: () => false,
        toggle: vi.fn(),
        showAll: vi.fn(),
        toggleFolded: vi.fn(),
        toggleSidebar: vi.fn(),
      }}
      onAddCalendar={vi.fn()}
    />
  )
  const view = renderWithI18n(sidebar(span))
  return { ...view, onSelectDate, show: (next: EventsSpan) => view.rerender(sidebar(next)) }
}

const day = (name: string): HTMLElement => screen.getByRole('button', { name })

describe("CalendarSidebar's mini month", () => {
  it('keeps focus and the tab stop on a picked day whose week starts in the month before', async () => {
    const { user, onSelectDate, show } = renderSidebar({ kind: 'week', start: { year: 2026, month: 11, day: 7 } })
    day('December 9, 2026').focus()
    await user.keyboard('{ArrowUp}{Enter}')
    expect(onSelectDate).toHaveBeenCalledExactlyOnceWith('2026-12-02')

    show({ kind: 'week', start: { year: 2026, month: 10, day: 30 } })
    expect(screen.getByRole('grid', { name: 'November 2026' })).toBeInTheDocument()
    expect(day('December 2, 2026')).toHaveFocus()
    expect(day('December 2, 2026')).toHaveAttribute('tabindex', '0')
    expect(day('November 30, 2026')).toHaveAttribute('tabindex', '-1')
  })
})
