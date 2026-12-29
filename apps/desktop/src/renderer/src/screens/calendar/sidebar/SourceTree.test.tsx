import { fakeVisibility } from '@renderer/screens/calendar/fake-visibility'
import { useCalendarVisibility } from '@renderer/screens/calendar/useCalendarVisibility'
import { fakePreferenceSource } from '@renderer/test/pushed-source'
import { renderWithI18n } from '@renderer/test/render'
import type { CalendarSource, CalendarSubscription, Space } from '@renderer/types'
import type { CalendarVisibilitySnapshot } from '@shared/ipc'
import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FeedList, SourceTree } from './SourceTree'

const work: Space = { key: 'work', name: 'Work' }

function objectType(key: string, label: string): CalendarSource {
  return {
    key,
    space: work.key,
    label,
    category: 'sage',
    icon: 'calendar',
    props: [],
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
}

const sources = [objectType('task', 'Task'), objectType('meeting', 'Meeting')]

function Harness(): React.JSX.Element {
  const visibility = useCalendarVisibility({ selection: undefined, feeds: undefined })
  return <SourceTree spaces={[work]} sources={sources} visibility={visibility} />
}

async function renderTree(hidden: string[]) {
  const source = fakePreferenceSource<CalendarVisibilitySnapshot>()
  vi.stubGlobal('api', { calendarVisibility: source })
  const view = renderWithI18n(<Harness />)
  await source.answer({ hidden, collapsed: false, collapsedSpaces: [] })
  return view
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('SourceTree', () => {
  it('draws each source as a checkbox named by what it does', async () => {
    await renderTree(['meeting'])
    expect(screen.getByRole('checkbox', { name: 'Hide Task' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Show Meeting' })).not.toBeChecked()
  })

  it('marks a space with only some of its sources shown as indeterminate', async () => {
    await renderTree(['meeting'])
    expect(screen.getByRole('checkbox', { name: 'Hide Work' })).toBePartiallyChecked()
  })

  it('toggles a source with Space', async () => {
    const { user } = await renderTree([])
    screen.getByRole('checkbox', { name: 'Hide Task' }).focus()
    await user.keyboard(' ')
    expect(screen.getByRole('checkbox', { name: 'Show Task' })).not.toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Hide Work' })).toBePartiallyChecked()
  })

  it('hides every source of a space when its mixed toggle is pressed with Space', async () => {
    const { user } = await renderTree(['meeting'])
    screen.getByRole('checkbox', { name: 'Hide Work' }).focus()
    await user.keyboard(' ')
    const space = screen.getByRole('checkbox', { name: 'Show Work' })
    expect(space).not.toBeChecked()
    expect(space).not.toBePartiallyChecked()
    expect(screen.getByRole('checkbox', { name: 'Show Task' })).not.toBeChecked()

    await user.keyboard(' ')
    expect(screen.getByRole('checkbox', { name: 'Hide Work' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Hide Meeting' })).toBeChecked()
  })
})

describe('FeedList', () => {
  it('toggles a subscription with Space', async () => {
    const feed: CalendarSubscription = {
      key: 'feed:holidays',
      id: 'holidays',
      name: 'Holidays',
      category: 'clay',
      colour: 'red',
      host: 'example.com',
      status: { state: 'synced' },
    }
    const visibility = fakeVisibility()
    const { user } = renderWithI18n(<FeedList feeds={[feed]} visibility={visibility} />)
    screen.getByRole('checkbox', { name: 'Hide Holidays' }).focus()
    await user.keyboard(' ')
    expect(visibility.toggle).toHaveBeenCalledWith(['feed:holidays'])
  })
})
