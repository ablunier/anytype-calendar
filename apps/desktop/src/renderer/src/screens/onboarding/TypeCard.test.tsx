import { mappingIn } from '@renderer/source/source-settings'
import { objectType } from '@renderer/test/fixtures'
import { renderWithI18n } from '@renderer/test/render'
import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { TypeCard } from './TypeCard'

const query = objectType('work', 'open-tasks', 'Open tasks', {
  query: {
    typeKey: 'task',
    typeLabel: 'Task',
    views: [
      { key: 'all', label: 'All' },
      { key: 'mine', label: 'Mine' },
    ],
  },
  props: [
    { key: 'due_date', label: 'Due date' },
    { key: 'start_date', label: 'Start date' },
    { key: 'end_date', label: 'End date' },
  ],
})

function renderCard() {
  const onChange = vi.fn()
  const view = renderWithI18n(
    <TypeCard type={query} checked mapping={mappingIn({}, query)} onToggle={() => {}} onChange={onChange} />,
  )
  return { ...view, onChange }
}

describe('TypeCard', () => {
  it.each([
    { field: 'View', option: 'Mine', change: { view: 'mine' } },
    { field: 'From date', option: 'Due date', change: { from: 'due_date' } },
    { field: 'To date (optional)', option: 'Due date', change: { to: 'due_date' } },
    { field: 'To date (optional)', option: 'None', change: { to: null } },
  ])('reports $option picked in $field', async ({ field, option, change }) => {
    const { user, onChange } = renderCard()
    await user.selectOptions(screen.getByRole('combobox', { name: field }), option)
    expect(onChange).toHaveBeenCalledExactlyOnceWith(change)
  })

  it('reports the time of day being included', async () => {
    const { user, onChange } = renderCard()
    await user.click(screen.getByRole('checkbox', { name: /time/i }))
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ includesTime: true })
  })
})
