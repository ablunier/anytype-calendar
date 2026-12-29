import { fakePreferenceSource } from '@renderer/test/pushed-source'
import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { usePreference, usePreferences } from './usePreferences'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('usePreferences', () => {
  function stubApi() {
    const api = {
      language: fakePreferenceSource(),
      weekNumbers: fakePreferenceSource(),
      weekStart: fakePreferenceSource(),
      timeFormat: fakePreferenceSource(),
      calendarView: fakePreferenceSource(),
      agendaDays: fakePreferenceSource(),
    }
    vi.stubGlobal('api', api)
    return api
  }

  it('starts every preference on its default', () => {
    stubApi()
    const { result } = renderHook(() => usePreferences())
    const values = Object.fromEntries(Object.entries(result.current).map(([key, { value }]) => [key, value]))
    expect(values).toEqual({
      language: null,
      weekNumbers: false,
      weekStart: 0,
      timeFormat: '24h',
      calendarView: 'month',
      agendaDays: 14,
    })
  })

  it('saves each preference to its own channel', () => {
    const api = stubApi()
    const { result } = renderHook(() => usePreferences())
    act(() => {
      result.current.language.save('gl')
      result.current.weekNumbers.save(true)
      result.current.weekStart.save(6)
      result.current.timeFormat.save('12h')
      result.current.calendarView.save('week')
      result.current.agendaDays.save(28)
    })
    expect(api.language.save).toHaveBeenCalledWith('gl')
    expect(api.weekNumbers.save).toHaveBeenCalledWith(true)
    expect(api.weekStart.save).toHaveBeenCalledWith(6)
    expect(api.timeFormat.save).toHaveBeenCalledWith('12h')
    expect(api.calendarView.save).toHaveBeenCalledWith('week')
    expect(api.agendaDays.save).toHaveBeenCalledWith(28)
  })
})

describe('usePreference', () => {
  it('holds the default until main answers', async () => {
    const source = fakePreferenceSource<number>()
    const { result } = renderHook(() => usePreference(source, 14))
    expect(result.current.value).toBe(14)
    await source.answer(28)
    expect(result.current.value).toBe(28)
  })

  it('follows what main pushes', async () => {
    const source = fakePreferenceSource<number>()
    const { result } = renderHook(() => usePreference(source, 14))
    await source.answer(28)
    source.push(7)
    expect(result.current.value).toBe(7)
  })

  it('shows a change at once and saves it', async () => {
    const source = fakePreferenceSource<number>()
    source.save.mockImplementation(() => new Promise(() => {}))
    const { result } = renderHook(() => usePreference(source, 14))
    await source.answer(14)
    act(() => result.current.save(28))
    expect(result.current.value).toBe(28)
    expect(source.save).toHaveBeenCalledWith(28)
  })

  it('logs a rejected save and shows the saved value again', async () => {
    const error = new Error('EACCES')
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    const source = fakePreferenceSource<number>()
    source.save.mockRejectedValue(error)
    const { result } = renderHook(() => usePreference(source, 14))
    await source.answer(7)
    await act(async () => result.current.save(28))
    expect(result.current.value).toBe(7)
    expect(logged).toHaveBeenCalledWith(expect.any(String), error)
  })

  it('takes a null main pushes as a value', async () => {
    const source = fakePreferenceSource<string | null>()
    const { result } = renderHook(() => usePreference(source, null))
    await source.answer('es')
    source.push(null)
    expect(result.current.value).toBeNull()
  })

  it('shows a null at once when it is the change made', async () => {
    const source = fakePreferenceSource<string | null>()
    const { result } = renderHook(() => usePreference(source, null))
    await source.answer('es')
    await act(async () => result.current.save(null))
    expect(result.current.value).toBeNull()
  })

  it('shows a saved null again when the save after it fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const source = fakePreferenceSource<string | null>()
    source.save.mockRejectedValue(new Error('EACCES'))
    const { result } = renderHook(() => usePreference(source, 'en'))
    await source.answer(null)
    await act(async () => result.current.save('es'))
    expect(result.current.value).toBeNull()
  })
})
