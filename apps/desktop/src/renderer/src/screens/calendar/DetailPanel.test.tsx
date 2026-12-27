import { renderWithI18n } from '@renderer/test/render'
import type { CalendarEvent } from '@renderer/types'
import { screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DetailPanel } from './DetailPanel'

const LONG_TEXT = 'Agenda of the quarterly review. '.repeat(20)

function eventWithText(id: string, text: string): CalendarEvent {
  return {
    id,
    title: id,
    type: 'task',
    space: 'work',
    rank: 0,
    date: '2026-11-11',
    allDay: true,
    details: [{ key: 'notes', kind: 'text', text }],
  }
}

function panel(event: CalendarEvent) {
  return (
    <DetailPanel
      detail={{ kind: 'event', event }}
      events={[event]}
      typesByKey={new Map()}
      spacesByKey={new Map()}
      readOnlyReason={null}
      picker={{ today: '2026-11-11', weekStart: 0, showWeekNumbers: false }}
      shownDays={{ first: '2026-11-01', last: '2026-11-30' }}
      onClose={() => {}}
      onOpenEvent={() => {}}
      onSetDone={() => {}}
      onReschedule={() => {}}
      onGoToDate={() => {}}
    />
  )
}

describe('DetailPanel long texts', () => {
  // jsdom lays nothing out, so a long text is told apart by its length.
  beforeEach(() => {
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(80)
    vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(function (this: Element) {
      return (this.textContent?.length ?? 0) > 100 ? 200 : 80
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shows no toggle on a short text opened after an expanded long one', async () => {
    const { user, rerender } = renderWithI18n(panel(eventWithText('review', LONG_TEXT)))
    await user.click(screen.getByRole('button', { name: 'Show more' }))

    rerender(panel(eventWithText('standup', 'Short note')))

    expect(screen.getByText('Short note')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Show (more|less)$/ })).not.toBeInTheDocument()
  })

  it('starts a long text collapsed in the next Event opened', async () => {
    const { user, rerender } = renderWithI18n(panel(eventWithText('review', LONG_TEXT)))
    await user.click(screen.getByRole('button', { name: 'Show more' }))

    rerender(panel(eventWithText('retro', LONG_TEXT)))

    expect(screen.getByRole('button', { name: 'Show more' })).toHaveAttribute('aria-expanded', 'false')
  })

  it('keeps a text expanded while the same object is reread or edited', async () => {
    const { user, rerender } = renderWithI18n(panel(eventWithText('review', LONG_TEXT)))
    await user.click(screen.getByRole('button', { name: 'Show more' }))

    rerender(panel(eventWithText('review', `${LONG_TEXT}One more point.`)))

    expect(screen.getByRole('button', { name: 'Show less' })).toHaveAttribute('aria-expanded', 'true')
  })
})
