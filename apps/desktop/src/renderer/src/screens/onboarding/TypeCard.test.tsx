import { renderWithI18n } from '@renderer/test/render'
import type { CalendarSource, DateMapping } from '@renderer/types'
import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { TypeCard } from './TypeCard'

const query: CalendarSource = {
  key: 'open-tasks',
  space: 'work',
  label: 'Open tasks',
  category: 'sage',
  icon: 'calendar',
  query: {
    typeKey: 'task',
    typeLabel: 'Task',
    views: [
      { key: 'all', label: 'All' },
      { key: 'mine', label: 'Mine' },
    ],
  },
  props: [
    { key: 'dueDate', label: 'Due date' },
    { key: 'startDate', label: 'Start date' },
    { key: 'endDate', label: 'End date' },
  ],
  selects: [],
  checkboxes: [],
  texts: [],
  panelProps: [],
  from: 'dueDate',
  to: null,
  includesTime: false,
  colourBy: null,
  panel: [],
  done: null,
  location: null,
}

const mapping: DateMapping = {
  from: 'startDate',
  to: 'endDate',
  includesTime: false,
  colourBy: null,
  panel: [],
  done: null,
  location: null,
  view: null,
}

describe('TypeCard', () => {
  it.each([
    { field: 'View', option: 'Mine', change: { view: 'mine' } },
    { field: 'From date', option: 'Due date', change: { from: 'dueDate' } },
    { field: 'To date (optional)', option: 'Due date', change: { to: 'dueDate' } },
    { field: 'To date (optional)', option: 'None', change: { to: null } },
  ])('reports $option picked in $field', async ({ field, option, change }) => {
    const onChange = vi.fn()
    const { user } = renderWithI18n(
      <TypeCard type={query} checked mapping={mapping} onToggle={() => {}} onChange={onChange} />,
    )
    await user.selectOptions(screen.getByRole('combobox', { name: field }), option)
    expect(onChange).toHaveBeenCalledExactlyOnceWith(change)
  })

  it('reports the time of day being included', async () => {
    const onChange = vi.fn()
    const { user } = renderWithI18n(
      <TypeCard type={query} checked mapping={mapping} onToggle={() => {}} onChange={onChange} />,
    )
    await user.click(screen.getByRole('checkbox', { name: /time/i }))
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ includesTime: true })
  })
})
