import { renderWithI18n } from '@renderer/test/render'
import { screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { MiniMonth } from './MiniMonth'

function renderMiniMonth() {
  const onSelectDate = vi.fn()
  const view = renderWithI18n(
    <MiniMonth
      label="Pick a day"
      opensOn="2026-11-10"
      marked={{ first: '2026-11-09', last: '2026-11-15' }}
      today="2026-11-11"
      weekStart={0}
      showWeekNumbers={false}
      min="2026-11-05"
      onSelectDate={onSelectDate}
    />,
  )
  return { ...view, onSelectDate, grid: screen.getByRole('grid', { name: 'November 2026' }) }
}

const day = (name: string): HTMLElement => screen.getByRole('button', { name })

describe('MiniMonth', () => {
  it('is a table whose columns are named by weekday, though it shows two letters of each', () => {
    const { grid } = renderMiniMonth()
    expect(grid.tagName).toBe('TABLE')
    const wednesday = within(grid).getByRole('columnheader', { name: 'Wed' })
    expect(wednesday).toHaveTextContent(/^We$/)
    expect(within(grid).getAllByRole('columnheader')).toHaveLength(7)
  })

  it('marks the chosen days as selected and today as the current date', () => {
    const { grid } = renderMiniMonth()
    const selected = within(grid)
      .getAllByRole('gridcell', { selected: true })
      .map((cell) => within(cell).getByRole('button').textContent)
    expect(selected).toEqual(['9', '10', '11', '12', '13', '14', '15'])
    expect(within(grid).getByRole('button', { name: 'November 11, 2026' })).toHaveAttribute('aria-current', 'date')
  })

  it('picks a day by its button, and not one before the minimum', async () => {
    const { user, grid, onSelectDate } = renderMiniMonth()
    await user.click(within(grid).getByRole('button', { name: 'November 20, 2026' }))
    expect(onSelectDate).toHaveBeenCalledWith('2026-11-20')

    const early = within(grid).getByRole('button', { name: 'November 4, 2026' })
    expect(early).toBeDisabled()
  })

  it('goes back to the month of the day it opens on when that changes, keeping focus', async () => {
    const { user, rerender, onSelectDate } = renderMiniMonth()
    await user.click(screen.getByRole('button', { name: 'Next month' }))
    await user.click(screen.getByRole('button', { name: 'December 2, 2026' }))
    expect(onSelectDate).toHaveBeenCalledWith('2026-12-02')
    rerender(
      <MiniMonth
        label="Pick a day"
        opensOn="2026-12-02"
        marked={{ first: '2026-12-02', last: '2026-12-02' }}
        today="2026-11-11"
        weekStart={0}
        showWeekNumbers={false}
        onSelectDate={onSelectDate}
      />,
    )
    expect(screen.getByRole('grid', { name: 'December 2026' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'December 2, 2026' })).toHaveFocus()
  })

  it('steps to the next month', async () => {
    const { user } = renderMiniMonth()
    await user.click(screen.getByRole('button', { name: 'Next month' }))
    expect(screen.getByRole('grid', { name: 'December 2026' })).toBeInTheDocument()
  })

  it('is one tab stop, on the first chosen day', async () => {
    const { user } = renderMiniMonth()
    await user.tab()
    await user.tab()
    await user.tab()
    expect(day('November 9, 2026')).toHaveFocus()
    await user.tab()
    expect(document.body).toHaveFocus()
  })

  it('moves by day and by week with the arrows, and to the ends of the month with Home and End', async () => {
    const { user } = renderMiniMonth()
    day('November 9, 2026').focus()

    await user.keyboard('{ArrowRight}')
    expect(day('November 10, 2026')).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(day('November 17, 2026')).toHaveFocus()
    await user.keyboard('{ArrowLeft}')
    expect(day('November 16, 2026')).toHaveFocus()
    await user.keyboard('{ArrowUp}')
    expect(day('November 9, 2026')).toHaveFocus()
    await user.keyboard('{End}')
    expect(day('November 30, 2026')).toHaveFocus()
    // The first of the month is before the minimum.
    await user.keyboard('{Home}')
    expect(day('November 5, 2026')).toHaveFocus()
    expect(day('November 5, 2026')).toHaveAttribute('tabindex', '0')
    expect(day('November 9, 2026')).toHaveAttribute('tabindex', '-1')
  })

  it('shows the next or previous month when the arrows pass the edge, with focus on that day', async () => {
    const { user } = renderMiniMonth()
    day('November 9, 2026').focus()
    await user.keyboard('{End}{ArrowRight}')
    expect(screen.getByRole('grid', { name: 'December 2026' })).toBeInTheDocument()
    expect(day('December 1, 2026')).toHaveFocus()

    await user.keyboard('{ArrowUp}')
    expect(screen.getByRole('grid', { name: 'November 2026' })).toBeInTheDocument()
    expect(day('November 24, 2026')).toHaveFocus()

    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('grid', { name: 'December 2026' })).toBeInTheDocument()
    expect(day('December 1, 2026')).toHaveFocus()
  })

  it('keeps the tab stop on a day just picked, and moves it to the chosen days when they change from outside', async () => {
    const { user, rerender, onSelectDate } = renderMiniMonth()
    const rerenderOn = (opensOn: string, first: string, last: string): void =>
      rerender(
        <MiniMonth
          label="Pick a day"
          opensOn={opensOn}
          marked={{ first, last }}
          today="2026-11-11"
          weekStart={0}
          showWeekNumbers={false}
          onSelectDate={onSelectDate}
        />,
      )

    // A month span opens on its 1st, not on the day picked in it.
    await user.click(day('November 20, 2026'))
    rerenderOn('2026-11-01', '2026-11-01', '2026-11-30')
    expect(day('November 20, 2026')).toHaveFocus()
    expect(day('November 20, 2026')).toHaveAttribute('tabindex', '0')

    rerenderOn('2026-11-02', '2026-11-02', '2026-11-08')
    expect(day('November 2, 2026')).toHaveAttribute('tabindex', '0')
  })

  it('keeps a tab stop in the month its buttons step to', async () => {
    const { user } = renderMiniMonth()
    await user.click(screen.getByRole('button', { name: 'Next month' }))
    await user.tab()
    expect(day('December 1, 2026')).toHaveFocus()
  })

  it('forgets the last focused day when its buttons step away from its month', async () => {
    const { user } = renderMiniMonth()
    // November 30 stays on screen as one of December's outside days.
    day('November 30, 2026').focus()
    await user.click(screen.getByRole('button', { name: 'Next month' }))
    await user.tab()
    expect(day('December 1, 2026')).toHaveFocus()
  })

  it('keeps a tab stop in a month that is wholly before the minimum but shows days after it', async () => {
    const { user } = renderWithI18n(
      <MiniMonth
        label="Pick a day"
        opensOn="2026-12-10"
        marked={{ first: '2026-12-10', last: '2026-12-10' }}
        today="2026-11-11"
        weekStart={0}
        showWeekNumbers={false}
        min="2026-12-01"
        onSelectDate={vi.fn()}
      />,
    )
    await user.click(screen.getByRole('button', { name: 'Previous month' }))
    await user.tab()
    await user.tab()
    expect(day('December 1, 2026')).toHaveFocus()
  })
})
