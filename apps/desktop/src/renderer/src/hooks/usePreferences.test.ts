import { fakePushedSource } from '@renderer/test/pushed-source'
import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { usePreference } from './usePreferences'

function preferenceSource<T>() {
  return Object.assign(fakePushedSource<T>(), { save: vi.fn(async (_value: T) => {}) })
}

afterEach(() => vi.restoreAllMocks())

describe('usePreference', () => {
  it('holds the default until main answers', async () => {
    const source = preferenceSource<number>()
    const { result } = renderHook(() => usePreference(source, 14))
    expect(result.current.value).toBe(14)
    await source.answer(28)
    expect(result.current.value).toBe(28)
  })

  it('follows what main pushes', async () => {
    const source = preferenceSource<number>()
    const { result } = renderHook(() => usePreference(source, 14))
    await source.answer(28)
    source.push(7)
    expect(result.current.value).toBe(7)
  })

  it('shows a change at once and saves it', async () => {
    const source = preferenceSource<number>()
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
    const source = preferenceSource<number>()
    source.save.mockRejectedValue(error)
    const { result } = renderHook(() => usePreference(source, 14))
    await source.answer(7)
    await act(async () => result.current.save(28))
    expect(result.current.value).toBe(7)
    expect(logged).toHaveBeenCalledWith(expect.any(String), error)
  })

  it('takes a null main pushes as a value', async () => {
    const source = preferenceSource<string | null>()
    const { result } = renderHook(() => usePreference(source, null))
    await source.answer('es')
    source.push(null)
    expect(result.current.value).toBeNull()
  })

  it('shows a saved null again when the save after it fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const source = preferenceSource<string | null>()
    source.save.mockRejectedValue(new Error('EACCES'))
    const { result } = renderHook(() => usePreference(source, 'en'))
    await source.answer(null)
    await act(async () => result.current.save('es'))
    expect(result.current.value).toBeNull()
  })
})
