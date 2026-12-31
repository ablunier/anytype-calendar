import en from '@renderer/i18n/locales/en.json'
import { objectType } from '@renderer/test/fixtures'
import { renderWithI18n } from '@renderer/test/render'
import { emptyDay } from '@renderer/test/time-grid'
import type { CalendarEvent } from '@renderer/types'
import type { EventsEditResult } from '@shared/ipc'
import { act, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { CalendarScreen, type CalendarScreenProps } from './CalendarScreen'
import { fakeVisibility } from './fake-visibility'
import { hiddenAnswers } from './useCalendarVisibility'

const edit = en.calendar.edit

const task = objectType('work', 'task', 'Task')
const note = objectType('work', 'note', 'Note')

const report: CalendarEvent = {
  id: 'obj-report',
  title: 'Write the report',
  type: task.key,
  source: { kind: 'type', typeKey: 'task' },
  space: 'work',
  rank: 0,
  date: '2026-11-11',
  until: '2026-11-12',
  allDay: true,
  done: false,
  details: [],
}

const minutes: CalendarEvent = {
  id: 'obj-minutes',
  title: 'Read the minutes',
  type: note.key,
  space: 'work',
  rank: 1,
  date: '2026-11-05',
  allDay: true,
  details: [],
}

/** The screen's props with their groups flattened, so a test names only the one it is about. */
type FlatProps = CalendarScreenProps['reading'] &
  CalendarScreenProps['contents'] &
  CalendarScreenProps['visibility'] &
  CalendarScreenProps['clock'] &
  CalendarScreenProps['appearance'] &
  CalendarScreenProps['editing'] &
  CalendarScreenProps['navigation'] &
  CalendarScreenProps['update'] &
  Pick<CalendarScreenProps, 'onOpenSettings' | 'onAddCalendar'>

function Screen(props: FlatProps): React.JSX.Element {
  return (
    <CalendarScreen
      reading={props}
      contents={props}
      visibility={props}
      clock={props}
      appearance={props}
      editing={props}
      navigation={props}
      update={props}
      onOpenSettings={props.onOpenSettings}
      onAddCalendar={props.onAddCalendar}
    />
  )
}

const edited = (result: EventsEditResult) => vi.fn().mockResolvedValue(result)

function renderCalendar(overrides: Partial<FlatProps> = {}) {
  const props: FlatProps = {
    span: { kind: 'month', year: 2026, month: 10 },
    events: [report, minutes],
    status: { state: 'synced', hasResult: true },
    types: [task, note],
    spaces: [{ key: 'work', name: 'Work' }],
    trackedSpaceKeys: ['work'],
    sources: [task, note],
    feeds: [],
    ...fakeVisibility(),
    tracksAnything: true,
    today: '2026-11-03',
    nowMinute: 600,
    theme: 'light',
    showWeekNumbers: false,
    weekStart: 0,
    editAccess: 'editable',
    creatableTypes: [task, note],
    collectionsBySpace: new Map(),
    onReschedule: edited({ ok: true }),
    onCreate: edited({ ok: true }),
    onSetDone: edited({ ok: true }),
    onSelectDate: vi.fn(),
    onToggleTheme: vi.fn(),
    onOpenSettings: vi.fn(),
    onAddCalendar: vi.fn(),
    onView: vi.fn(),
    onPrev: vi.fn(),
    onNext: vi.fn(),
    onToday: vi.fn(),
    onReread: vi.fn(),
    updateNotice: null,
    onOpenRelease: vi.fn(),
    onDismissUpdate: vi.fn(),
    ...overrides,
  }
  const view = renderWithI18n(<Screen {...props} />)
  const update = (changes: Partial<FlatProps>): void => view.rerender(<Screen {...props} {...changes} />)
  return { ...view, props, update }
}

const grid = (): HTMLElement => screen.getByRole('grid', { name: 'Month' })
// A cell is named by its day number and then by the objects in it.
const day = (n: number): HTMLElement => within(grid()).getByRole('gridcell', { name: new RegExp(`^${n}\\b`) })
const eventPanel = (): HTMLElement | null => screen.queryByRole('complementary', { name: 'Event detail' })
const createDialog = (): HTMLElement | null => screen.queryByRole('dialog', { name: 'New object' })

async function createOn(user: ReturnType<typeof renderCalendar>['user'], emptySlot: HTMLElement): Promise<void> {
  await user.dblClick(emptySlot)
  await user.type(within(createDialog() as HTMLElement).getByRole('textbox', { name: 'Name' }), 'Plan the trip')
  await user.click(screen.getByRole('button', { name: 'Create' }))
}

describe('CalendarScreen edit results', () => {
  it('says why in a toast when a create fails, and keeps the dialog open', async () => {
    const { user } = renderCalendar({ onCreate: edited({ ok: false, failure: 'not-granted' }) })
    await createOn(user, day(20))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      `“Plan the trip” wasn't created. ${edit.failure.notGranted}`,
    )
    expect(createDialog()).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Plan the trip')
  })

  it('calls an object with no name Untitled when its create fails', async () => {
    const { user } = renderCalendar({ onCreate: edited({ ok: false, failure: 'not-granted' }) })
    await user.dblClick(day(20))
    await user.click(screen.getByRole('button', { name: 'Create' }))
    expect(await screen.findByRole('alert')).toHaveTextContent("“Untitled” wasn't created.")
  })

  it('says why in a toast when a change of dates fails', async () => {
    const { user, props } = renderCalendar({
      onReschedule: edited({ ok: false, failure: 'rejected', message: 'The object is locked.' }),
    })
    await user.click(screen.getByRole('button', { name: 'Write the report' }))
    await user.click(screen.getByRole('button', { name: 'Remove end date' }))
    expect(props.onReschedule).toHaveBeenCalledWith(expect.objectContaining({ id: report.id }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Anytype refused the change: The object is locked.')
  })

  it('edits an object through the query that draws it once its type is hidden', async () => {
    const viaQuery: CalendarEvent = {
      ...report,
      type: 'work:query:q_open',
      source: { kind: 'query', queryId: 'q_open' },
      rank: 1,
    }
    const openTasks = { ...task, key: viaQuery.type }
    const { user, props } = renderCalendar({
      events: [report, viaQuery],
      types: [task, openTasks, note],
      sources: [task, openTasks, note],
      ...hiddenAnswers([task.key]),
    })
    await user.click(screen.getByRole('button', { name: 'Write the report' }))
    await user.click(screen.getByRole('switch', { name: 'Done' }))
    expect(props.onSetDone).toHaveBeenCalledWith(
      expect.objectContaining({ id: report.id, source: { kind: 'query', queryId: 'q_open' } }),
    )
    await user.click(screen.getByRole('button', { name: 'Remove end date' }))
    expect(props.onReschedule).toHaveBeenCalledWith(
      expect.objectContaining({ id: report.id, source: { kind: 'query', queryId: 'q_open' } }),
    )
  })

  it('reads a rejected edit as Anytype being unreachable', async () => {
    const { user, props } = renderCalendar({ onSetDone: vi.fn().mockRejectedValue(new Error('IPC failed')) })
    await user.click(screen.getByRole('button', { name: 'Write the report' }))
    await user.click(screen.getByRole('switch', { name: 'Done' }))
    expect(props.onSetDone).toHaveBeenCalledWith({
      spaceId: 'work',
      id: report.id,
      source: { kind: 'type', typeKey: 'task' },
      done: true,
    })
    expect(await screen.findByRole('alert')).toHaveTextContent(edit.failure.unreachable)
  })

  it('says so when a created object could not be added to its collection', async () => {
    const { user } = renderCalendar({ onCreate: edited({ ok: true, collection: { failure: 'gone' } }) })
    await createOn(user, day(20))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      `“Plan the trip” was created, but not added to the collection. ${edit.failure.gone}`,
    )
    expect(createDialog()).not.toBeInTheDocument()
  })

  it('shows no toast when an edit lands', async () => {
    const { user, props } = renderCalendar()
    await createOn(user, day(20))
    expect(props.onCreate).toHaveBeenCalledOnce()
    expect(createDialog()).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('CalendarScreen creating', () => {
  it('opens the create dialog on the day double-clicked', async () => {
    const { user, props } = renderCalendar()
    await user.dblClick(day(20))
    expect(createDialog()).toHaveAccessibleDescription('November 20, 2026')
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Plan the trip')
    await user.click(screen.getByRole('button', { name: 'Create' }))
    expect(props.onCreate).toHaveBeenCalledWith({
      spaceId: 'work',
      typeKey: 'task',
      name: 'Plan the trip',
      at: { day: { year: 2026, month: 10, day: 20 }, minute: null },
    })
  })

  it.each([
    ['read-only', edit.readOnly.key],
    ['checking', edit.readOnly.checking],
  ] as const)('when the session is %s, says why instead', async (editAccess, reason) => {
    const { user } = renderCalendar({ editAccess })
    await user.dblClick(day(20))
    expect(screen.getByRole('alert')).toHaveTextContent(reason)
    expect(createDialog()).not.toBeInTheDocument()
  })

  it.each([
    ['editable', 'true'],
    ['read-only', 'false'],
  ] as const)('when the session is %s, sets draggable to %s', (editAccess, draggable) => {
    renderCalendar({ editAccess })
    expect(within(grid()).getByRole('button', { name: /Write the report/ })).toHaveAttribute('draggable', draggable)
  })

  it('with no type to create, says to choose one in Settings', async () => {
    const { user } = renderCalendar({ creatableTypes: [] })
    await user.dblClick(day(20))
    expect(screen.getByRole('alert')).toHaveTextContent(edit.noTypes)
    expect(createDialog()).not.toBeInTheDocument()
  })

  it('with every type to create hidden, says to show one', async () => {
    const { user } = renderCalendar({ creatableTypes: [task], ...hiddenAnswers([task.key]) })
    await user.dblClick(day(20))
    expect(screen.getByRole('alert')).toHaveTextContent(edit.typesHidden)
    expect(createDialog()).not.toBeInTheDocument()
  })
})

describe('CalendarScreen with a create cancelled while pending', () => {
  /** Leaves a second dialog open, filled in, with the first one's create still pending. */
  async function cancelThenOpenAnother(emptySlot: () => HTMLElement, overrides: Partial<FlatProps> = {}) {
    let finish: (result: EventsEditResult) => void = () => {}
    const pending = new Promise<EventsEditResult>((resolve) => {
      finish = resolve
    })
    const { user } = renderCalendar({ onCreate: vi.fn().mockReturnValue(pending), ...overrides })
    await createOn(user, emptySlot())
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await user.dblClick(emptySlot())
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Book the hotel')
    return (result: EventsEditResult) => act(async () => finish(result))
  }

  const monthDay = (): HTMLElement => day(20)
  const timeGridDay = (): HTMLElement => emptyDay(document.body, '2026-11-20')

  it.each([
    ['month', { kind: 'month', year: 2026, month: 10 }, monthDay],
    ['week', { kind: 'week', start: { year: 2026, month: 10, day: 16 } }, timeGridDay],
    ['day', { kind: 'day', start: { year: 2026, month: 10, day: 20 } }, timeGridDay],
  ] as const)(
    'in the %s view, leaves the next dialog open, as typed, when the first create finishes',
    async (_, span, emptySlot) => {
      const finish = await cancelThenOpenAnother(emptySlot, { span })
      await finish({ ok: true })
      expect(createDialog()).toHaveAccessibleDescription('November 20, 2026')
      expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Book the hotel')
    },
  )

  it('names the object that failed, not the one of the dialog now open', async () => {
    const finish = await cancelThenOpenAnother(monthDay)
    await finish({ ok: false, failure: 'unreachable' })
    expect(screen.getByRole('alert')).toHaveTextContent(`“Plan the trip” wasn't created. ${edit.failure.unreachable}`)
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Book the hotel')
  })
})

describe('CalendarScreen detail panel', () => {
  it('opens the day selected', async () => {
    const { user } = renderCalendar()
    await user.click(day(11))
    expect(day(11)).toHaveAttribute('aria-selected', 'true')
    const panel = screen.getByRole('complementary', { name: 'Day detail' })
    expect(within(panel).getByRole('heading', { name: 'November 11, 2026' })).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: /Write the report/ })).toBeInTheDocument()
  })

  it('shows the latest copy of the object open, and stays open when it moves out of the span', async () => {
    const { user, update } = renderCalendar()
    await user.click(screen.getByRole('button', { name: 'Write the report' }))
    expect(within(eventPanel() as HTMLElement).getByRole('heading', { name: 'Write the report' })).toBeInTheDocument()

    // Moved into December: drawn so while the write is in flight.
    const moved = { ...report, title: 'Write the final report', date: '2026-12-02', until: '2026-12-03' }
    update({ events: [moved, minutes] })
    const panel = eventPanel() as HTMLElement
    expect(within(panel).getByRole('heading', { name: 'Write the final report' })).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'Go to date' })).toBeInTheDocument()

    // The span read after the write no longer holds it.
    update({ events: [minutes] })
    expect(
      within(eventPanel() as HTMLElement).getByRole('heading', { name: 'Write the final report' }),
    ).toBeInTheDocument()
  })

  it("closes when the object's source is hidden", async () => {
    const { user, update } = renderCalendar()
    await user.click(screen.getByRole('button', { name: 'Write the report' }))
    expect(eventPanel()).toBeInTheDocument()
    update(hiddenAnswers([task.key]))
    expect(eventPanel()).not.toBeInTheDocument()
  })

  it('comes back, with the latest copy, when the source is shown again', async () => {
    const { user, update } = renderCalendar()
    await user.click(screen.getByRole('button', { name: 'Write the report' }))
    const renamed = { ...report, title: 'Write the final report' }
    update({ events: [renamed, minutes], ...hiddenAnswers([task.key]) })
    expect(eventPanel()).not.toBeInTheDocument()
    update({ events: [renamed, minutes] })
    expect(
      within(eventPanel() as HTMLElement).getByRole('heading', { name: 'Write the final report' }),
    ).toBeInTheDocument()
  })
})

describe('CalendarScreen with a timed range that ends at midnight', () => {
  const evening: CalendarEvent = {
    ...report,
    id: 'obj-dinner',
    title: 'Dinner',
    date: '2026-11-11',
    time: '22:00',
    until: '2026-11-12',
    end: '00:00',
    allDay: false,
  }
  const week = { kind: 'week', start: { year: 2026, month: 10, day: 9 } } as const

  it('draws it in the hour grid, not the all-day band, and leaves it off the next day', async () => {
    const { user } = renderCalendar({ span: week, events: [evening] })
    const hours = screen.getByRole('table', { name: 'Week' })
    // A bar in the band would be a second button of the same name, outside the table.
    expect(screen.getByRole('button', { name: /Dinner/ })).toBe(within(hours).getByRole('button', { name: /Dinner/ }))

    await user.click(screen.getByRole('button', { name: /^Thu\s*12$/ }))
    const panel = screen.getByRole('complementary', { name: 'Day detail' })
    expect(within(panel).queryByRole('button', { name: /Dinner/ })).not.toBeInTheDocument()
  })

  it('offers to go to its date once the day it ends on is all the span holds of it', async () => {
    const { user, update } = renderCalendar({ span: week, events: [evening] })
    await user.click(screen.getByRole('button', { name: /Dinner/ }))
    const goToDate = (): HTMLElement | null =>
      within(eventPanel() as HTMLElement).queryByRole('button', { name: 'Go to date' })
    expect(goToDate()).not.toBeInTheDocument()

    update({ events: [{ ...evening, date: '2026-11-08', until: '2026-11-09' }] })
    expect(goToDate()).toBeInTheDocument()
  })
})

describe('CalendarScreen changing span', () => {
  const december = { kind: 'month', year: 2026, month: 11 } as const
  // The mini month has arrows of the same name; the navigator's come first.
  const nextButton = (): HTMLElement => screen.getAllByRole('button', { name: 'Next month' })[0] as HTMLElement

  it('keeps focus on Next, so pressing it again moves on again', async () => {
    const { user, props, update } = renderCalendar()
    nextButton().focus()
    await user.keyboard('{Enter}')
    update({ span: december })
    expect(nextButton()).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(props.onNext).toHaveBeenCalledTimes(2)
  })

  it('keeps focus on Next after a key that could not move through the grid', async () => {
    const { user, update } = renderCalendar()
    day(20).focus()
    // The first End reaches the last day; the second has nowhere to go.
    await user.keyboard('{End}{End}')
    nextButton().focus()
    update({ span: december })
    expect(nextButton()).toHaveFocus()
  })

  it('keeps focus in the view switcher, so the arrows keep moving through it', async () => {
    const onView = vi.fn()
    const { user, update } = renderCalendar({ onView })
    await user.click(screen.getByRole('radio', { name: 'Month' }))
    await user.keyboard('{ArrowLeft}')
    expect(onView).toHaveBeenLastCalledWith('week')
    update({ span: { kind: 'week', start: { year: 2026, month: 10, day: 1 } } })
    expect(screen.getByRole('radio', { name: 'Week' })).toHaveFocus()
    await user.keyboard('{ArrowLeft}')
    expect(onView).toHaveBeenLastCalledWith('day')
  })

  it('neither scrolls nor folds the all-day band when it receives an equal week again', async () => {
    const scrollTo = vi.spyOn(Element.prototype, 'scrollTo')
    const week = () => ({ kind: 'week', start: { year: 2026, month: 10, day: 9 } }) as const
    const crowd = Array.from({ length: 6 }, (_, index) => ({ ...minutes, id: `obj-${index}` }))
    const events = crowd.map((event) => ({ ...event, date: '2026-11-11' }))
    const { user, update } = renderCalendar({ span: week(), events })
    await user.click(screen.getByRole('button', { name: /more on/ }))
    scrollTo.mockClear()

    update({ span: week() })
    expect(screen.getByRole('button', { name: 'Show less' })).toBeInTheDocument()
    expect(scrollTo).not.toHaveBeenCalled()
    scrollTo.mockRestore()
  })

  it('starts the new span with no day selected and no panel', async () => {
    const { user, update } = renderCalendar()
    await user.click(day(11))
    expect(screen.getByRole('complementary', { name: 'Day detail' })).toBeInTheDocument()
    update({ span: december, events: [] })
    expect(screen.queryByRole('complementary', { name: 'Day detail' })).not.toBeInTheDocument()
    expect(within(grid()).queryAllByRole('gridcell', { selected: true })).toEqual([])
  })

  it('closes the panel of an object that the new span holds too, in a newer copy', async () => {
    const { user, update } = renderCalendar()
    await user.click(screen.getByRole('button', { name: 'Write the report' }))
    update({ span: december, events: [{ ...report, title: 'Write the final report', until: '2026-12-02' }] })
    expect(eventPanel()).not.toBeInTheDocument()
  })
})

describe('CalendarScreen empty states', () => {
  it('with nothing tracked, points to Settings', async () => {
    const { user, props } = renderCalendar({ tracksAnything: false, events: [] })
    expect(screen.getByText('Choose what goes on the calendar')).toBeInTheDocument()
    expect(screen.queryByRole('grid', { name: 'Month' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Open Settings' }))
    expect(props.onOpenSettings).toHaveBeenCalledOnce()
  })

  it('with everything hidden, offers to show it all', async () => {
    const { user, props } = renderCalendar(hiddenAnswers([task.key, note.key]))
    expect(screen.getByText('Everything is hidden')).toBeInTheDocument()
    expect(screen.queryByRole('grid', { name: 'Month' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Show all' }))
    expect(props.showAll).toHaveBeenCalledOnce()
  })

  it('with the span not read, says so and offers to read it again', async () => {
    const { user, props } = renderCalendar({
      events: null,
      status: { state: 'error', detail: { kind: 'unreachable' }, hasResult: false },
    })
    expect(screen.getByText("Couldn't read November 2026")).toBeInTheDocument()
    expect(screen.queryByRole('grid', { name: 'Month' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(props.onReread).toHaveBeenCalledOnce()
  })

  it('with nothing dated in a month nothing can be created in, says so', () => {
    renderCalendar({ events: [], editAccess: 'read-only' })
    expect(screen.getByText('Nothing dated in November 2026')).toBeInTheDocument()
    expect(screen.queryByRole('grid', { name: 'Month' })).not.toBeInTheDocument()
  })
})

describe('CalendarScreen agenda', () => {
  // Today, 3 November, is the agenda's first day; it runs to the 16th.
  const agenda = { kind: 'agenda', start: { year: 2026, month: 10, day: 3 }, days: 14 } as const
  const call: CalendarEvent = {
    id: 'obj-call',
    title: 'Call the bank',
    type: task.key,
    source: { kind: 'type', typeKey: 'task' },
    space: 'work',
    rank: 0,
    date: '2026-11-05',
    time: '10:30',
    until: '2026-11-05',
    end: '11:00',
    allDay: false,
    location: 'Office',
    done: false,
    details: [],
  }
  const list = (): HTMLElement => screen.getByRole('list', { name: 'Agenda' })
  const header = (name: RegExp): HTMLElement => within(list()).getByRole('button', { name })

  it('lists today and the days that hold something, in order', () => {
    renderCalendar({ span: agenda, events: [report, minutes, call] })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Nov 3\s*–\s*16, 2026/)
    const days = within(list())
      .getAllByRole('button')
      .filter((button) => button.closest('h2'))
      .map((button) => button.textContent)
    expect(days).toEqual(['TodayTue, Nov 3', 'Thu, Nov 52 events', 'Wed, Nov 111 event', 'Thu, Nov 121 event'])
    expect(screen.getByText('Nothing else today')).toBeInTheDocument()
  })

  it("draws a row's times, type, space, place and day of a range", () => {
    renderCalendar({ span: agenda, events: [report, call] })
    const row = within(list()).getByRole('button', { name: /Call the bank/ })
    expect(row).toHaveTextContent('10:30 – 11:00')
    expect(row).toHaveTextContent('Task · Work')
    expect(row).toHaveTextContent('Office')
    expect(
      within(list())
        .getAllByRole('button', { name: /Write the report/ })
        .map((r) => r.textContent),
    ).toEqual([expect.stringContaining('Day 1 of 2'), expect.stringContaining('Day 2 of 2')])
  })

  it('opens the panel of a row, where ticking it done updates the list', async () => {
    const { user, props, update } = renderCalendar({ span: agenda, events: [call] })
    await user.click(within(list()).getByRole('button', { name: /Call the bank/ }))
    await user.click(within(eventPanel() as HTMLElement).getByRole('switch', { name: 'Done' }))
    expect(props.onSetDone).toHaveBeenCalledWith({
      spaceId: 'work',
      id: call.id,
      source: { kind: 'type', typeKey: 'task' },
      done: true,
    })

    update({ events: [{ ...call, done: true }] })
    expect(within(list()).getByText('Call the bank')).toHaveClass('line-through')
  })

  it("opens a day's panel from its header", async () => {
    const { user } = renderCalendar({ span: agenda, events: [call] })
    await user.click(header(/Thu, Nov 5/))
    const panel = screen.getByRole('complementary', { name: 'Day detail' })
    expect(within(panel).getByRole('heading', { name: 'November 5, 2026' })).toBeInTheDocument()
  })

  it('draws an all-day row muted, as the day panel does, and a done row that is over faded once', () => {
    const over = { ...call, date: '2026-11-03', until: '2026-11-03', time: '08:00', end: '09:00', done: true }
    renderCalendar({ span: agenda, events: [minutes, over] })
    const allDay = within(list()).getByRole('button', { name: /all-day/ })
    expect(within(allDay).getByText('all-day')).toHaveClass('text-ink-tertiary')
    const title = within(list()).getByText('Call the bank')
    expect(title).toHaveClass('line-through')
    expect(title).not.toHaveClass('opacity-60')
    expect(title.closest('button')).toHaveClass('opacity-60')
  })

  it('opens scrolled to today when the agenda starts before it, and at the top when it starts today', () => {
    // jsdom lays nothing out, so today's day is given a place of its own.
    const offsetTop = vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.hasAttribute('data-today') ? 240 : 0
    })
    const scrollTo = vi.spyOn(Element.prototype, 'scrollTo')
    const { unmount } = renderCalendar({
      span: { kind: 'agenda', start: { year: 2026, month: 10, day: 1 }, days: 14 },
      events: [call],
    })
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 240 })
    unmount()

    renderCalendar({ span: agenda, events: [call] })
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 0 })
    scrollTo.mockRestore()
    offsetTop.mockRestore()
  })

  it('with nothing in two weeks that take in today, names them without sending the reader back', () => {
    renderCalendar({ span: { kind: 'agenda', start: { year: 2026, month: 10, day: 1 }, days: 14 }, events: [] })
    expect(screen.getByText(/Nothing in Nov 1\s*–\s*14, 2026/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Back to today' })).not.toBeInTheDocument()
  })

  it('with nothing in the next two weeks, says so', () => {
    renderCalendar({ span: agenda, events: [] })
    expect(screen.getByText('Nothing in the next 2 weeks')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Back to today' })).not.toBeInTheDocument()
  })

  it('with nothing in two weeks elsewhere, names them and offers to go back to today', async () => {
    const { user, props } = renderCalendar({
      span: { kind: 'agenda', start: { year: 2026, month: 11, day: 1 }, days: 14 },
      events: [],
    })
    expect(screen.getByText(/Nothing in Dec 1\s*–\s*14, 2026/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Back to today' }))
    expect(props.onToday).toHaveBeenCalledTimes(1)
  })

  it.each([
    [7, 'Previous week', 'Next week', 'Nothing in the next week'],
    [14, 'Previous 2 weeks', 'Next 2 weeks', 'Nothing in the next 2 weeks'],
    [28, 'Previous 4 weeks', 'Next 4 weeks', 'Nothing in the next 4 weeks'],
  ] as const)('at %i days, names its length on the arrows and when it is empty', (days, previous, next, nothing) => {
    renderCalendar({ span: { ...agenda, days }, events: [] })
    expect(screen.getByRole('button', { name: previous })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: next })).toBeInTheDocument()
    expect(screen.getByText(nothing)).toBeInTheDocument()
  })

  it('lists only the days its own length covers', () => {
    renderCalendar({ span: { ...agenda, days: 7 }, events: [report, minutes, call] })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Nov 3\s*–\s*9, 2026/)
    expect(within(list()).queryByRole('button', { name: /Wed, Nov 11/ })).not.toBeInTheDocument()
  })
})
