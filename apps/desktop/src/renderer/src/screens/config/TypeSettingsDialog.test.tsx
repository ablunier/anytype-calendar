import { renderWithI18n } from '@renderer/test/render'
import type { CalendarSource, DateMapping } from '@renderer/types'
import { screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { TypeSettingsDialog } from './TypeSettingsDialog'

const task: CalendarSource = {
  key: 'task',
  space: 'work',
  label: 'Task',
  category: 'sage',
  icon: 'calendar',
  props: [
    { key: 'dueDate', label: 'Due date' },
    { key: 'startDate', label: 'Start date' },
    { key: 'endDate', label: 'End date' },
  ],
  selects: [{ key: 'status', label: 'Status' }],
  checkboxes: [{ key: 'doneFlag', label: 'Done flag' }],
  texts: [{ key: 'place', label: 'Place' }],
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
  colourBy: 'status',
  panel: [],
  done: 'doneFlag',
  location: 'place',
  view: null,
}

function renderDialog(type: CalendarSource = task, shown: DateMapping = mapping) {
  const handlers = {
    onClose: vi.fn(),
    onChange: vi.fn(),
  }
  const view = renderWithI18n(<TypeSettingsDialog type={type} open mapping={shown} {...handlers} />)
  return { ...view, ...handlers }
}

const select = (name: string) => screen.getByRole('combobox', { name })
const optionLabels = (name: string) =>
  within(select(name))
    .getAllByRole('option')
    .map((option) => option.textContent)

describe('TypeSettingsDialog', () => {
  it.each([
    { field: 'To date (optional)', none: 'None', change: { to: null } },
    { field: 'Colour', none: 'Type colour', change: { colourBy: null } },
    { field: 'Done', none: 'None', change: { done: null } },
    { field: 'Location', none: 'None', change: { location: null } },
  ])('reports null for $none in $field', async ({ field, none, change }) => {
    const { user, onChange } = renderDialog()
    await user.selectOptions(select(field), none)
    expect(onChange).toHaveBeenCalledExactlyOnceWith(change)
  })

  it('reports the property picked', async () => {
    const { user, onChange } = renderDialog()
    await user.selectOptions(select('To date (optional)'), 'Due date')
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ to: 'dueDate' })
    await user.selectOptions(select('Location'), 'None')
    await user.selectOptions(select('Location'), 'Place')
    expect(onChange).toHaveBeenLastCalledWith({ location: 'place' })
  })

  it.each([
    { field: 'From date', option: 'Due date', change: { from: 'dueDate' } },
    { field: 'Done', option: 'Done flag', change: { done: 'doneFlag' }, start: { done: null } },
    { field: 'Colour', option: 'Status', change: { colourBy: 'status' }, start: { colourBy: null } },
  ])('reports $option picked in $field', async ({ field, option, change, start }) => {
    const { user, onChange } = renderDialog(task, { ...mapping, ...start })
    await user.selectOptions(select(field), option)
    expect(onChange).toHaveBeenCalledExactlyOnceWith(change)
  })

  it('reports the time of day being included', async () => {
    const { user, onChange } = renderDialog()
    await user.click(screen.getByRole('checkbox', { name: /time/i }))
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ includesTime: true })
  })

  it('reports the properties the panel is to show', async () => {
    const { user, onChange } = renderDialog({
      ...task,
      panelProps: [{ key: 'notes', label: 'Notes', format: 'text' }],
    })
    await user.click(screen.getByRole('checkbox', { name: /Notes/ }))
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ panel: ['notes'] })
  })

  it('leaves the chosen From date out of the To options', () => {
    renderDialog()
    expect(optionLabels('From date')).toEqual(['Due date', 'Start date', 'End date'])
    expect(optionLabels('To date (optional)')).toEqual(['None', 'Due date', 'End date'])
  })

  it('disables Colour, and says why, for a type with no select property', () => {
    renderDialog({ ...task, selects: [] })
    expect(select('Colour')).toBeDisabled()
    expect(screen.getByText('Add a select property to this type in Anytype to colour by it')).toBeInTheDocument()
  })

  it('enables Colour, without the hint, for a type with a select property', () => {
    renderDialog()
    expect(select('Colour')).toBeEnabled()
    expect(optionLabels('Colour')).toEqual(['Type colour', 'Status'])
    expect(screen.queryByText('Add a select property to this type in Anytype to colour by it')).not.toBeInTheDocument()
  })

  it('offers a View only for a query', () => {
    renderDialog()
    expect(screen.queryByRole('combobox', { name: 'View' })).not.toBeInTheDocument()
  })

  it('offers a query’s views, the first until another is picked', async () => {
    const query: CalendarSource = {
      ...task,
      key: 'open-tasks',
      label: 'Open tasks',
      query: {
        typeKey: 'task',
        typeLabel: 'Task',
        views: [
          { key: 'all', label: 'All' },
          { key: 'mine', label: 'Mine' },
        ],
      },
    }
    const { user, onChange } = renderDialog(query)
    expect(screen.getByRole('dialog', { name: 'Open tasks' })).toHaveAccessibleDescription('Query over Task')
    expect(select('View')).toHaveDisplayValue('All')

    await user.selectOptions(select('View'), 'Mine')
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ view: 'mine' })
  })
})
