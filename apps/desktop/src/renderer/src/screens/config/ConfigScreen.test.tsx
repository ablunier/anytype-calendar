import { objectType } from '@renderer/test/fixtures'
import { renderWithI18n } from '@renderer/test/render'
import type { CalendarSelection, CalendarSubscription } from '@renderer/types'
import { screen } from '@testing-library/react'
import { StrictMode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ConfigScreen, type ConfigScreenProps } from './ConfigScreen'

const task = objectType('work', 'task', 'Task', {
  props: [
    { key: 'start_date', label: 'Start date' },
    { key: 'end_date', label: 'End date' },
    { key: 'due_date', label: 'Due date' },
  ],
})
const work = { key: 'work', name: 'Work' }

const LAST_CHANGE_FAILED = 'Your last change could not be saved.'

function configProps(overrides: Partial<ConfigScreenProps> = {}): ConfigScreenProps {
  return {
    spaces: [work],
    types: [task],
    sync: { state: 'synced', hasResult: true },
    hasNotGrantedSpaces: false,
    initial: { spaceKeys: ['work'], typeKeys: [], dates: {} },
    apiKey: { hint: 'ab12', issuedAt: Date.UTC(2026, 10, 1) },
    access: null,
    language: 'en',
    onLanguage: vi.fn(),
    showWeekNumbers: false,
    onShowWeekNumbers: vi.fn(),
    weekStart: 0,
    onWeekStart: vi.fn(),
    calendarView: 'month',
    onCalendarView: vi.fn(),
    agendaDays: 14,
    onAgendaDays: vi.fn(),
    timeFormat: '24h',
    onTimeFormat: vi.fn(),
    onBack: vi.fn(),
    onReread: vi.fn(),
    onSave: vi.fn().mockResolvedValue(undefined),
    onCopyKey: vi.fn().mockResolvedValue(true),
    onSignOut: vi.fn(),
    appVersion: '1.0.0',
    updateAvailable: null,
    onOpenRelease: vi.fn(),
    feeds: [],
    feedActions: {
      onAdd: vi.fn(),
      onEdit: vi.fn(),
      onRemove: vi.fn(),
      onReorder: vi.fn(),
      onRefresh: vi.fn(),
    },
    ...overrides,
  }
}

const taskCheckbox = (): HTMLElement => screen.getByRole('checkbox', { name: 'Show Task objects on the calendar' })

describe('ConfigScreen saving', () => {
  it('saves every pick on each change to the spaces and types', async () => {
    const props = configProps()
    const { user } = renderWithI18n(<ConfigScreen {...props} />)

    await user.click(taskCheckbox())
    expect(props.onSave).toHaveBeenLastCalledWith({ spaceKeys: ['work'], typeKeys: [task.key], dates: {} })

    await user.click(screen.getByRole('checkbox', { name: 'Work' }))
    expect(props.onSave).toHaveBeenLastCalledWith({ spaceKeys: [], typeKeys: [task.key], dates: {} })
    expect(props.onSave).toHaveBeenCalledTimes(2)
  })

  it('saves nothing on mount, even under StrictMode', () => {
    const props = configProps()
    renderWithI18n(
      <StrictMode>
        <ConfigScreen {...props} />
      </StrictMode>,
    )
    expect(taskCheckbox()).not.toBeChecked()
    expect(props.onSave).not.toHaveBeenCalled()
  })

  it('says the last change failed until a later save lands', async () => {
    const onSave = vi.fn().mockRejectedValueOnce(new Error('disk full')).mockResolvedValue(undefined)
    const { user } = renderWithI18n(<ConfigScreen {...configProps({ onSave })} />)

    await user.click(taskCheckbox())
    expect(await screen.findByText(LAST_CHANGE_FAILED)).toBeInTheDocument()

    await user.click(taskCheckbox())
    expect(onSave).toHaveBeenCalledTimes(2)
    expect(screen.queryByText(LAST_CHANGE_FAILED)).not.toBeInTheDocument()
  })
})

describe('ConfigScreen first read', () => {
  it('starts the Selection from the saved selection over the read types', async () => {
    // Before the read, App has no types to read the saved dates over, so it hands on none.
    const unread: CalendarSelection = { spaceKeys: ['work'], typeKeys: [task.key], dates: {} }
    const saved: CalendarSelection = {
      ...unread,
      dates: {
        [task.key]: {
          from: 'due_date',
          to: null,
          includesTime: false,
          colourBy: null,
          panel: [],
          done: null,
          location: null,
          view: null,
        },
      },
    }
    const props = configProps({ types: [], initial: unread, sync: { state: 'syncing', hasResult: false } })
    const { user, rerender } = renderWithI18n(<ConfigScreen {...props} />)
    expect(screen.getByText('Reading your spaces…')).toBeInTheDocument()

    rerender(<ConfigScreen {...props} types={[task]} initial={saved} sync={{ state: 'synced', hasResult: true }} />)
    expect(taskCheckbox()).toBeChecked()
    expect(screen.getByText('Due date · all day')).toBeInTheDocument()
    expect(props.onSave).not.toHaveBeenCalled()

    await user.click(screen.getByRole('checkbox', { name: 'Work' }))
    expect(props.onSave).toHaveBeenCalledWith({ ...saved, spaceKeys: [] })
  })

  it('keeps what was typed in the add-a-calendar form, and its refusal, through the first read', async () => {
    const onAdd = vi.fn().mockResolvedValue({ ok: false, failure: 'invalid-url' })
    const props = configProps({
      types: [],
      sync: { state: 'syncing', hasResult: false },
      feedActions: { ...configProps().feedActions, onAdd },
    })
    const { user, rerender } = renderWithI18n(<ConfigScreen {...props} />)

    await user.type(screen.getByRole('textbox', { name: 'iCal address' }), 'nope')
    await user.type(screen.getByRole('textbox', { name: 'Name (optional)' }), 'Team')
    await user.click(screen.getByRole('radio', { name: 'Teal' }))
    await user.click(screen.getByRole('button', { name: /^Add calendar$/ }))
    await user.type(screen.getByRole('textbox', { name: 'iCal address' }), '!')

    rerender(<ConfigScreen {...props} types={[task]} sync={{ state: 'synced', hasResult: true }} />)

    expect(screen.getByRole('textbox', { name: 'iCal address' })).toHaveValue('nope!')
    expect(screen.getByRole('textbox', { name: 'Name (optional)' })).toHaveValue('Team')
    expect(screen.getByRole('radio', { name: 'Teal' })).toBeChecked()
    expect(screen.getByRole('textbox', { name: 'iCal address' })).toHaveAccessibleDescription(/isn't a web address/)
  })

  it('keeps an open subscription editor and a pending removal confirmation through the first read', async () => {
    const holidays: CalendarSubscription = {
      key: 'feed:holidays',
      id: 'holidays',
      name: 'Holidays',
      category: 'clay',
      colour: 'red',
      host: 'example.com',
      status: { state: 'synced' },
    }
    const birthdays: CalendarSubscription = { ...holidays, key: 'feed:birthdays', id: 'birthdays', name: 'Birthdays' }
    const props = configProps({ types: [], sync: { state: 'syncing', hasResult: false }, feeds: [holidays, birthdays] })
    const { user, rerender } = renderWithI18n(<ConfigScreen {...props} />)

    await user.click(screen.getByRole('button', { name: 'Edit Holidays' }))
    await user.type(screen.getByRole('textbox', { name: 'Name' }), ' 2027')
    await user.click(screen.getByRole('button', { name: 'Remove Birthdays' }))
    rerender(<ConfigScreen {...props} types={[task]} sync={{ state: 'synced', hasResult: true }} />)
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Holidays 2027')
    expect(screen.getByText('Remove it?')).toBeInTheDocument()
  })
})

describe('ConfigScreen add-a-calendar focus', () => {
  it('scrolls the form back into view when the first read lands while the focus is in it', () => {
    const scrollIntoView = vi.fn()
    Element.prototype.scrollIntoView = scrollIntoView
    const props = configProps({ types: [], sync: { state: 'syncing', hasResult: false }, focusAddFeed: true })
    const { rerender } = renderWithI18n(<ConfigScreen {...props} />)
    expect(screen.getByRole('textbox', { name: 'iCal address' })).toHaveFocus()
    scrollIntoView.mockClear()

    rerender(<ConfigScreen {...props} types={[task]} sync={{ state: 'synced', hasResult: true }} />)
    expect(scrollIntoView).toHaveBeenCalledOnce()
  })

  it('leaves the scroll alone when the focus has gone elsewhere', () => {
    const scrollIntoView = vi.fn()
    Element.prototype.scrollIntoView = scrollIntoView
    const props = configProps({ types: [], sync: { state: 'syncing', hasResult: false }, focusAddFeed: true })
    const { rerender } = renderWithI18n(<ConfigScreen {...props} />)
    screen.getByRole('textbox', { name: 'iCal address' }).blur()
    scrollIntoView.mockClear()

    rerender(<ConfigScreen {...props} types={[task]} sync={{ state: 'synced', hasResult: true }} />)
    expect(scrollIntoView).not.toHaveBeenCalled()
  })
})

describe('ConfigScreen sync errors', () => {
  it('offers to read the spaces again', async () => {
    const props = configProps({
      types: [],
      sync: { state: 'error', detail: { kind: 'unreachable' }, hasResult: false },
    })
    const { user } = renderWithI18n(<ConfigScreen {...props} />)
    expect(screen.getByText('Read your spaces again')).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: 'Work' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(props.onReread).toHaveBeenCalledOnce()
  })
})

describe('ConfigScreen agenda length', () => {
  it('offers one, two or four weeks, and saves the one chosen in days', async () => {
    const props = configProps()
    const { user } = renderWithI18n(<ConfigScreen {...props} />)
    const select = screen.getByRole('combobox', { name: 'Agenda shows' })
    expect(select).toHaveValue('14')
    expect(Array.from((select as HTMLSelectElement).options, (option) => option.text)).toEqual([
      '1 week',
      '2 weeks',
      '4 weeks',
    ])

    await user.selectOptions(select, '1 week')
    expect(props.onAgendaDays).toHaveBeenLastCalledWith(7)
    await user.selectOptions(select, '4 weeks')
    expect(props.onAgendaDays).toHaveBeenLastCalledWith(28)
  })
})
