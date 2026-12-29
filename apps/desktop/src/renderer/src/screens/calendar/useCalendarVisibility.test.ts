import { fakePreferenceSource } from '@renderer/test/pushed-source'
import type { CalendarEvent } from '@renderer/types'
import type { CalendarVisibilitySnapshot, FeedsSnapshot, SchemaSelectionSnapshot } from '@shared/ipc'
import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useCalendarVisibility } from './useCalendarVisibility'

const TASK = 'sp_1:task'
const NOTE = 'sp_1:note'
const OPEN = 'sp_1:query:q_open'
const HOLIDAYS = 'feed:holidays'

const SELECTION: SchemaSelectionSnapshot = {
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
      {
        spaceId: 'sp_1',
        typeKey: 'note',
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
}

const FEEDS: FeedsSnapshot = {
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
}

const EVERYTHING_SHOWN: CalendarVisibilitySnapshot = { hidden: [], collapsed: false, collapsedSpaces: [] }

type Read = Parameters<typeof useCalendarVisibility>[0]

function renderVisibility(read: Read = { selection: SELECTION, feeds: FEEDS }) {
  const source = fakePreferenceSource<CalendarVisibilitySnapshot>()
  vi.stubGlobal('api', { calendarVisibility: source })
  const view = renderHook(useCalendarVisibility, { initialProps: read })
  const visibility = () => view.result.current
  const lastSaved = () => source.save.mock.lastCall?.[0]
  return { ...view, source, visibility, lastSaved }
}

const event = (id: string, type: string, rank: number, date = '2026-09-03'): CalendarEvent => ({
  id,
  title: id,
  type,
  space: 'sp_1',
  rank,
  date,
  allDay: true,
  details: [],
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('useCalendarVisibility', () => {
  it('shows everything, with the sidebar open and no space folded, until main answers', () => {
    const { visibility } = renderVisibility()
    expect(visibility().stateOf([TASK, HOLIDAYS])).toBe('shown')
    expect(visibility().sidebarCollapsed).toBe(false)
    expect(visibility().isFolded('sp_1')).toBe(false)
  })

  it('takes what main pushes', async () => {
    const { source, visibility } = renderVisibility()
    await source.answer({ hidden: [TASK], collapsed: true, collapsedSpaces: ['sp_1'] })
    expect(visibility().stateOf([TASK])).toBe('hidden')
    expect(visibility().sidebarCollapsed).toBe(true)
    expect(visibility().isFolded('sp_1')).toBe(true)

    source.push(EVERYTHING_SHOWN)
    expect(visibility().stateOf([TASK])).toBe('shown')
    expect(visibility().sidebarCollapsed).toBe(false)
    expect(visibility().isFolded('sp_1')).toBe(false)
  })

  it('shows a toggle made before main first answers, then what main says', async () => {
    const { source, visibility, lastSaved } = renderVisibility()
    await act(async () => visibility().toggle([TASK]))
    expect(visibility().stateOf([TASK])).toBe('hidden')
    expect(lastSaved()).toEqual({ ...EVERYTHING_SHOWN, hidden: [TASK] })

    await source.answer(EVERYTHING_SHOWN)
    expect(visibility().stateOf([TASK])).toBe('shown')
  })

  it('says whether all, none or some of several sources are Hidden', async () => {
    const { source, visibility } = renderVisibility()
    await source.answer({ ...EVERYTHING_SHOWN, hidden: [TASK] })
    expect(visibility().stateOf([OPEN, HOLIDAYS])).toBe('shown')
    expect(visibility().stateOf([TASK, HOLIDAYS])).toBe('mixed')
    expect(visibility().stateOf([TASK])).toBe('hidden')
    expect(visibility().stateOf([])).toBe('shown')
  })

  it('hides what is shown, and shows it again', () => {
    const { visibility, lastSaved } = renderVisibility()
    act(() => visibility().toggle([TASK]))
    expect(visibility().stateOf([TASK])).toBe('hidden')
    expect(lastSaved()).toEqual({ ...EVERYTHING_SHOWN, hidden: [TASK] })

    act(() => visibility().toggle([TASK]))
    expect(visibility().stateOf([TASK])).toBe('shown')
    expect(lastSaved()).toEqual(EVERYTHING_SHOWN)
  })

  it('hides the rest of a partly Hidden group, leaving other sources as they were', async () => {
    const { source, visibility, lastSaved } = renderVisibility()
    await source.answer({ ...EVERYTHING_SHOWN, hidden: [HOLIDAYS, TASK] })
    act(() => visibility().toggle([TASK, NOTE]))
    expect(visibility().stateOf([TASK, NOTE])).toBe('hidden')
    expect(lastSaved()?.hidden).toContain(HOLIDAYS)
  })

  it('counts two quick toggles in a row, though nothing renders between them', () => {
    const { visibility, source, lastSaved } = renderVisibility()
    const { toggle } = visibility()
    act(() => {
      toggle([TASK])
      toggle([HOLIDAYS])
    })
    expect(source.save).toHaveBeenCalledTimes(2)
    expect(lastSaved()?.hidden).toEqual([TASK, HOLIDAYS])

    const again = visibility().toggle
    act(() => {
      again([TASK])
      again([TASK])
    })
    expect(source.save).toHaveBeenCalledTimes(4)
    expect(lastSaved()?.hidden).toEqual([HOLIDAYS, TASK])
  })

  it.each<[string, Read]>([
    ['the Selection', { selection: undefined, feeds: FEEDS }],
    ['a saved Selection', { selection: { phase: 'unset' }, feeds: FEEDS }],
    ['the Subscriptions', { selection: SELECTION, feeds: undefined }],
  ])('forgets nothing on a toggle before %s has been read', async (_what, read) => {
    const { source, visibility, lastSaved } = renderVisibility(read)
    await source.answer({ ...EVERYTHING_SHOWN, hidden: ['sp_1:gone', 'feed:gone'] })
    act(() => visibility().toggle([TASK]))
    expect(lastSaved()?.hidden).toEqual(['sp_1:gone', 'feed:gone', TASK])
  })

  it('keeps a Hidden Source on a toggle before the first schema sync', async () => {
    // Nothing of the schema is told to the module: the saved Selection alone says what is kept.
    const { source, visibility, lastSaved } = renderVisibility()
    await source.answer({ ...EVERYTHING_SHOWN, hidden: [TASK] })
    act(() => visibility().toggle([HOLIDAYS]))
    expect(lastSaved()?.hidden).toEqual([TASK, HOLIDAYS])
  })

  it('forgets, on the next toggle, what the Selection dropped and a removed Subscription', async () => {
    const { source, visibility, lastSaved } = renderVisibility()
    await source.answer({ ...EVERYTHING_SHOWN, hidden: [TASK, 'sp_1:dropped', 'feed:removed'] })
    act(() => visibility().toggle([HOLIDAYS]))
    expect(lastSaved()?.hidden).toEqual([TASK, HOLIDAYS])
  })

  it('goes by what it was last told has been read', async () => {
    const { source, visibility, lastSaved, rerender } = renderVisibility({ selection: undefined, feeds: undefined })
    await source.answer({ ...EVERYTHING_SHOWN, hidden: ['feed:removed'] })
    rerender({ selection: SELECTION, feeds: FEEDS })
    act(() => visibility().toggle([TASK]))
    expect(lastSaved()?.hidden).toEqual([TASK])
  })

  it('forgets every Hidden source on Show all, even those not read yet', async () => {
    const { source, visibility, lastSaved } = renderVisibility({ selection: undefined, feeds: undefined })
    await source.answer({ hidden: [TASK, HOLIDAYS], collapsed: true, collapsedSpaces: ['sp_1'] })
    act(() => visibility().showAll())
    expect(lastSaved()).toEqual({ hidden: [], collapsed: true, collapsedSpaces: ['sp_1'] })
  })

  it('folds and unfolds a space without hiding anything', () => {
    const { visibility, lastSaved } = renderVisibility()
    act(() => visibility().toggleFolded('sp_1'))
    expect(visibility().isFolded('sp_1')).toBe(true)
    expect(lastSaved()).toEqual({ ...EVERYTHING_SHOWN, collapsedSpaces: ['sp_1'] })

    act(() => visibility().toggleFolded('sp_1'))
    expect(visibility().isFolded('sp_1')).toBe(false)
    expect(lastSaved()).toEqual(EVERYTHING_SHOWN)
  })

  it('collapses the sidebar and opens it again', () => {
    const { visibility, lastSaved } = renderVisibility()
    act(() => visibility().toggleSidebar())
    expect(visibility().sidebarCollapsed).toBe(true)
    expect(lastSaved()).toEqual({ ...EVERYTHING_SHOWN, collapsed: true })

    act(() => visibility().toggleSidebar())
    expect(visibility().sidebarCollapsed).toBe(false)
  })
})

describe('drawn', () => {
  async function renderHiding(hidden: string[]) {
    const view = renderVisibility()
    await view.source.answer({ ...EVERYTHING_SHOWN, hidden })
    return view.visibility()
  }

  it('keeps everything, in the order given, when nothing is Hidden', async () => {
    const events = [event('early', OPEN, 1, '2026-09-01'), event('late', TASK, 0, '2026-09-09')]
    expect((await renderHiding([])).drawn(events)).toEqual(events)
  })

  it("drops a Hidden source's events", async () => {
    const events = [event('a', TASK, 0), event('b', OPEN, 1)]
    expect((await renderHiding([TASK])).drawn(events)).toEqual([events[1]])
  })

  it('draws an object a type and a query both bring once, as the type places it', async () => {
    const asType = event('shared', TASK, 0, '2026-09-20')
    const asQuery = event('shared', OPEN, 1, '2026-09-03')
    expect((await renderHiding([])).drawn([asQuery, asType])).toEqual([asType])
  })

  it('draws it as the query places it once the type is Hidden', async () => {
    const asType = event('shared', TASK, 0, '2026-09-20')
    const asQuery = event('shared', OPEN, 1, '2026-09-03')
    expect((await renderHiding([TASK])).drawn([asQuery, asType])).toEqual([asQuery])
  })

  it('draws it through the first shown of two queries', async () => {
    const first = event('shared', 'sp_1:query:q_a', 1)
    const second = event('shared', 'sp_1:query:q_b', 2)
    expect((await renderHiding([])).drawn([second, first])).toEqual([first])
    expect((await renderHiding(['sp_1:query:q_a'])).drawn([second, first])).toEqual([second])
  })

  it('tells apart equal ids in different spaces', async () => {
    const other = { ...event('same', TASK, 0), space: 'sp_2' }
    expect((await renderHiding([])).drawn([event('same', TASK, 0), other])).toHaveLength(2)
  })

  it('stays the same function until what is Hidden changes', () => {
    const { visibility } = renderVisibility()
    const { drawn } = visibility()
    act(() => visibility().toggleSidebar())
    expect(visibility().drawn).toBe(drawn)
    act(() => visibility().toggle([TASK]))
    expect(visibility().drawn).not.toBe(drawn)
  })
})
