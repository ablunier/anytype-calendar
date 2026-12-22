import { fakePushedSource } from '@renderer/test/pushed-source'
import type { CalendarVisibilitySnapshot } from '@shared/ipc'
import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useCalendarVisibility } from './useCalendarVisibility'

function stubVisibility() {
  const source = fakePushedSource<CalendarVisibilitySnapshot>()
  const save = vi.fn(async (_visibility: CalendarVisibilitySnapshot) => {})
  vi.stubGlobal('api', { calendarVisibility: { ...source, save } })
  return { source, save }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('useCalendarVisibility', () => {
  it('shows everything, with the sidebar open, until main answers', () => {
    stubVisibility()
    const { result } = renderHook(() => useCalendarVisibility())
    expect(result.current[0]).toEqual({ hidden: [], collapsed: false, collapsedSpaces: [] })
  })

  it('builds each update on the one saved before it, though main has not pushed either', () => {
    const { save } = stubVisibility()
    const { result } = renderHook(() => useCalendarVisibility())
    const [, update] = result.current
    update((current) => ({ ...current, hidden: [...current.hidden, 'sp_1:task'] }))
    update((current) => ({ ...current, collapsed: !current.collapsed }))
    expect(save.mock.calls).toEqual([
      [{ hidden: ['sp_1:task'], collapsed: false, collapsedSpaces: [] }],
      [{ hidden: ['sp_1:task'], collapsed: true, collapsedSpaces: [] }],
    ])
  })

  it('takes a pushed value in place of the one it had', async () => {
    const { source } = stubVisibility()
    const { result } = renderHook(() => useCalendarVisibility())
    await source.answer({ hidden: ['sp_1:task'], collapsed: false, collapsedSpaces: [] })
    const pushed = { hidden: [], collapsed: true, collapsedSpaces: ['sp_2'] }
    source.push(pushed)
    expect(result.current[0]).toEqual(pushed)
  })

  it('counts two updates with an unrelated render between them', () => {
    const { save } = stubVisibility()
    const { result, rerender } = renderHook(() => useCalendarVisibility())
    act(() => result.current[1]((current) => ({ ...current, hidden: [...current.hidden, 'sp_1:task'] })))
    rerender()
    act(() => result.current[1]((current) => ({ ...current, collapsed: !current.collapsed })))
    expect(save.mock.calls).toEqual([
      [{ hidden: ['sp_1:task'], collapsed: false, collapsedSpaces: [] }],
      [{ hidden: ['sp_1:task'], collapsed: true, collapsedSpaces: [] }],
    ])
  })

  it('shows an update before main answers, then main wins', async () => {
    const { source } = stubVisibility()
    const { result } = renderHook(() => useCalendarVisibility())
    act(() => result.current[1]((current) => ({ ...current, collapsed: true })))
    expect(result.current[0].collapsed).toBe(true)
    await source.answer({ hidden: [], collapsed: false, collapsedSpaces: [] })
    expect(result.current[0].collapsed).toBe(false)
  })

  it('builds the next update on a pushed value, not on the one it had saved', async () => {
    const { source, save } = stubVisibility()
    const { result } = renderHook(() => useCalendarVisibility())
    await act(async () => result.current[1]((current) => ({ ...current, collapsed: true })))
    source.push({ hidden: ['sp_1:task'], collapsed: false, collapsedSpaces: [] })
    act(() => result.current[1]((current) => ({ ...current, collapsedSpaces: ['sp_2'] })))
    expect(save).toHaveBeenLastCalledWith({ hidden: ['sp_1:task'], collapsed: false, collapsedSpaces: ['sp_2'] })
  })
})
