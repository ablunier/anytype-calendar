import { fakePushedSource } from '@renderer/test/pushed-source'
import { renderWithI18n } from '@renderer/test/render'
import { act, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import type { CalendarScreenProps } from './screens/calendar/CalendarScreen'

const shown = vi.hoisted(() => ({ props: [] as unknown[] }))
vi.mock('./screens/calendar/CalendarScreen', () => ({
  CalendarScreen: (props: unknown) => {
    shown.props.push(props)
    return null
  },
}))

type Sources = Record<string, ReturnType<typeof fakePushedSource<unknown>>>

/** A `window.api` whose every group is a pending pushed source that also accepts saves. */
function stubApi(): Sources {
  const sources: Sources = {}
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  window.api = new Proxy(
    {},
    {
      get(_target, key: string) {
        sources[key] ??= Object.assign(fakePushedSource<unknown>(), { save: vi.fn(async () => {}) })
        return sources[key]
      },
    },
  ) as unknown as typeof window.api
  return sources
}

/** Enough for the signed-out card: the gate only needs each snapshot present. */
async function answerExcept(sources: Sources, skip: string): Promise<void> {
  const answers: Record<string, unknown> = {
    session: { phase: 'signed-out' },
    schema: { phase: 'idle' },
    schemaSelection: {},
    events: {},
    feeds: {},
  }
  for (const [key, value] of Object.entries(answers)) if (key !== skip) await sources[key].answer(value)
}

describe('App', () => {
  let sources: Sources
  beforeEach(() => {
    sources = stubApi()
  })
  afterEach(() => vi.unstubAllGlobals())

  it('draws nothing, and no recovery screen, before main first answers', () => {
    const { container } = renderWithI18n(<App />)
    expect(container.textContent).toBe('')
  })

  it('shows the recovery screen when the first read of state it waits for fails', async () => {
    const { user } = renderWithI18n(<App />)
    const reload = vi.fn()
    vi.stubGlobal('location', { ...window.location, reload })
    await sources.session.fail(new Error('ipc down'))
    expect(screen.getByText('Something went wrong')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Reload' }))
    expect(reload).toHaveBeenCalledOnce()
  })

  it('draws the app after a reload once main answers the reads that failed', async () => {
    const first = renderWithI18n(<App />)
    await sources.session.fail(new Error('ipc down'))
    expect(screen.getByText('Something went wrong')).toBeTruthy()
    first.unmount()

    const { container } = renderWithI18n(<App />)
    await answerExcept(sources, '')
    expect(screen.queryByText('Something went wrong')).toBeNull()
    expect(container.textContent).not.toBe('')
  })

  it('draws the app on its defaults when only a preference read fails', async () => {
    const { container } = renderWithI18n(<App />)
    await sources.theme.fail(new Error('ipc down'))
    await sources.weekStart.fail(new Error('ipc down'))
    await answerExcept(sources, '')
    expect(screen.queryByText('Something went wrong')).toBeNull()
    expect(container.textContent).not.toBe('')
  })

  it('carries on and draws the app when a push arrives after the failed read', async () => {
    const { container } = renderWithI18n(<App />)
    await sources.session.fail(new Error('ipc down'))
    expect(screen.getByText('Something went wrong')).toBeTruthy()
    await answerExcept(sources, 'session')
    sources.session.push({ phase: 'signed-out' })
    expect(screen.queryByText('Something went wrong')).toBeNull()
    expect(container.textContent).not.toBe('')
  })

  describe('on the calendar', () => {
    const NOW = new Date('2026-09-14T10:00:00')
    const task = {
      key: 'task',
      name: 'Task',
      icon: null,
      dateProperties: [{ key: 'due_date', name: 'Due date' }],
      checkboxProperties: [],
      textProperties: [],
      panelProperties: [],
      selectProperties: [],
    }

    async function showCalendar(): Promise<void> {
      await sources.session.answer({ phase: 'connected', key: { hint: 'ab12', issuedAt: 1 }, access: null })
      await sources.schema.answer({
        phase: 'synced',
        last: {
          spaces: [{ id: 'sp_1', name: 'Personal', types: [task], queries: [], collections: [] }],
          hasNotGrantedSpaces: false,
          syncedAt: NOW.getTime(),
        },
      })
      await sources.schemaSelection.answer({
        phase: 'saved',
        selection: {
          spaceIds: ['sp_1'],
          types: [
            {
              spaceId: 'sp_1',
              typeKey: 'task',
              from: 'due_date',
              to: null,
              includesTime: false,
              colourBy: null,
              panel: [],
              done: null,
              location: null,
            },
          ],
          queries: [],
        },
      })
      await sources.events.answer({
        phase: 'loaded',
        last: {
          span: { kind: 'month', year: 2026, month: 8 },
          objects: [
            {
              id: 'obj_1',
              spaceId: 'sp_1',
              source: { kind: 'type', typeKey: 'task' },
              rank: 0,
              title: 'Ship it',
              start: new Date(2026, 8, 14).getTime(),
              end: null,
              allDay: true,
              details: [],
            },
          ],
          loadedAt: NOW.getTime(),
        },
      })
      await sources.feeds.answer({
        subscriptions: [
          {
            id: 'holidays',
            name: 'Holidays',
            colour: 'red',
            host: 'example.com',
            status: { reading: false, readAt: null, error: null },
          },
        ],
        window: { start: 0, end: 1 },
        events: [],
      })
    }

    const last = (): CalendarScreenProps => shown.props.at(-1) as CalendarScreenProps

    beforeEach(() => {
      vi.useFakeTimers({ now: NOW, toFake: ['setInterval', 'clearInterval', 'Date'] })
      shown.props.length = 0
    })
    afterEach(() => vi.useRealTimers())

    it('hands the calendar the same lists after a clock tick that changes no data', async () => {
      renderWithI18n(<App />)
      await showCalendar()
      const before = last()
      await act(async () => {
        vi.advanceTimersByTime(30_000)
      })
      const after = last()
      expect(after).not.toBe(before)
      expect(after.reading.events).not.toBeNull()
      expect(after.reading.events).toBe(before.reading.events)
      expect(after.contents.sources).toBe(before.contents.sources)
      expect(after.contents.spaces).toBe(before.contents.spaces)
      expect(after.contents.types).toBe(before.contents.types)
      expect(after.reading.span).toBe(before.reading.span)
    })

    it.each([
      ['there is no schema sync yet', { phase: 'idle' }],
      ['the sync failed with no earlier result', { phase: 'failed', failure: 'unreachable' }],
    ])('keeps a Hidden Source saved when a Subscription is hidden while %s', async (_when, schema) => {
      renderWithI18n(<App />)
      await showCalendar()
      await sources.calendarVisibility.answer({ hidden: ['sp_1:task'], collapsed: false, collapsedSpaces: [] })
      sources.schema.push(schema)

      act(() => last().visibility.onSetSourcesShown(['feed:holidays'], false))

      expect(window.api.calendarVisibility.save).toHaveBeenCalledWith(
        expect.objectContaining({ hidden: ['sp_1:task', 'feed:holidays'] }),
      )
    })

    it('forgets every Hidden key on Show all, even of Sources not read yet', async () => {
      renderWithI18n(<App />)
      await showCalendar()
      await sources.calendarVisibility.answer({
        hidden: ['sp_1:task', 'feed:holidays'],
        collapsed: false,
        collapsedSpaces: [],
      })
      sources.schema.push({ phase: 'idle' })

      act(() => last().visibility.onShowAllSources())

      expect(window.api.calendarVisibility.save).toHaveBeenCalledWith(expect.objectContaining({ hidden: [] }))
    })

    it('forgets, on the next save, what the Selection dropped and a removed Subscription', async () => {
      renderWithI18n(<App />)
      await showCalendar()
      await sources.calendarVisibility.answer({
        hidden: ['sp_1:task', 'sp_1:note', 'feed:removed'],
        collapsed: false,
        collapsedSpaces: [],
      })

      act(() => last().visibility.onSetSourcesShown(['feed:holidays'], false))

      expect(window.api.calendarVisibility.save).toHaveBeenCalledWith(
        expect.objectContaining({ hidden: ['sp_1:task', 'feed:holidays'] }),
      )
    })

    it('still moves the current time on a tick', async () => {
      renderWithI18n(<App />)
      await showCalendar()
      const before = last()
      await act(async () => {
        vi.advanceTimersByTime(60_000)
      })
      expect(last().clock.nowMinute).toBe(before.clock.nowMinute + 1)
      expect(before.reading.status).toMatchObject({ detail: { elapsed: { key: 'justNow' } } })
      expect(last().reading.status).toMatchObject({ detail: { elapsed: { key: 'minutesAgo', count: 1 } } })
    })
  })

  describe('at the end of onboarding', () => {
    const NOT_SAVED = 'Your choices could not be saved. Try again.'

    async function showOnboarding(): Promise<void> {
      await sources.session.answer({ phase: 'connected', key: { hint: 'ab12', issuedAt: 1 }, access: null })
      await sources.schema.answer({
        phase: 'synced',
        last: {
          spaces: [{ id: 'sp_1', name: 'Personal', types: [], queries: [], collections: [] }],
          hasNotGrantedSpaces: false,
          syncedAt: 0,
        },
      })
      await sources.schemaSelection.answer({ phase: 'unset' })
      await sources.events.answer({ phase: 'idle' })
      await sources.feeds.answer({ subscriptions: [], window: { start: 0, end: 1 }, events: [] })
    }

    /** A save that works pushes the Selection before it resolves, as main does. */
    function failFirstSave() {
      const save = vi.mocked(window.api.schemaSelection.save)
      save.mockRejectedValueOnce(new Error('disk full')).mockImplementation(async (selection) => {
        sources.schemaSelection.push({ phase: 'saved', selection })
      })
      return save
    }

    it('says so when Continue fails, keeps the choices, and goes on once a retry works', async () => {
      const { user } = renderWithI18n(<App />)
      await showOnboarding()
      const save = failFirstSave()

      await user.click(screen.getByRole('checkbox', { name: 'Personal' }))
      await user.click(screen.getByRole('button', { name: 'Continue' }))

      expect(screen.getByRole('alert')).toHaveTextContent(NOT_SAVED)
      expect(screen.getByRole('checkbox', { name: 'Personal' })).toBeChecked()

      await user.click(screen.getByRole('button', { name: 'Continue' }))

      expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ spaceIds: ['sp_1'] }))
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Continue' })).not.toBeInTheDocument()
    })

    it('takes the message down while a retry runs, so a second failure shows it anew', async () => {
      const { user } = renderWithI18n(<App />)
      await showOnboarding()
      let failRetry: (error: Error) => void = () => {}
      failFirstSave().mockImplementationOnce(() => new Promise((_resolve, reject) => (failRetry = reject)))
      const skip = screen.getByRole('button', { name: 'Skip' })

      await user.click(skip)
      await user.click(skip)

      expect(screen.queryByRole('alert')).not.toBeInTheDocument()

      await act(async () => failRetry(new Error('disk full')))

      expect(screen.getByRole('alert')).toHaveTextContent(NOT_SAVED)
    })

    it('ignores Continue and Skip while a save is running', async () => {
      const { user } = renderWithI18n(<App />)
      await showOnboarding()
      const save = vi.mocked(window.api.schemaSelection.save).mockImplementation(() => new Promise(() => {}))

      await user.click(screen.getByRole('checkbox', { name: 'Personal' }))
      await user.click(screen.getByRole('button', { name: 'Continue' }))
      await user.click(screen.getByRole('button', { name: 'Continue' }))
      await user.click(screen.getByRole('button', { name: 'Skip' }))
      await user.click(screen.getByRole('button', { name: 'Skip for now' }))

      expect(save).toHaveBeenCalledOnce()
      expect(save).toHaveBeenCalledWith(expect.objectContaining({ spaceIds: ['sp_1'] }))
    })

    // Skip is in the header and, once the account is read, in the footer too.
    it.each(['Skip', 'Skip for now'])('says so when %s fails, and goes on once a retry works', async (name) => {
      const { user } = renderWithI18n(<App />)
      await showOnboarding()
      failFirstSave()

      await user.click(screen.getByRole('button', { name }))

      expect(screen.getByRole('alert')).toHaveTextContent(NOT_SAVED)

      await user.click(screen.getByRole('button', { name }))

      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
    })
  })
})
