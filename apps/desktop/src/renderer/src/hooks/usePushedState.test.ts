import { fakePushedSource } from '@renderer/test/pushed-source'
import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { usePushedRead, usePushedState } from './usePushedState'

describe('usePushedState', () => {
  it('is undefined until main first answers, then holds the answer', async () => {
    const source = fakePushedSource<string>()
    const { result } = renderHook(() => usePushedState(source))
    expect(result.current).toBeUndefined()
    await source.answer('answered')
    expect(result.current).toBe('answered')
  })

  it('subscribes before it asks', () => {
    const source = fakePushedSource<string>()
    renderHook(() => usePushedState(source))
    const [subscribed] = source.onChange.mock.invocationCallOrder
    const [asked] = source.get.mock.invocationCallOrder
    expect(subscribed).toBeLessThan(asked)
  })

  it('keeps a push that lands before the answer over the answer', async () => {
    const source = fakePushedSource<string>()
    const { result } = renderHook(() => usePushedState(source))
    source.push('pushed')
    await source.answer('stale')
    expect(result.current).toBe('pushed')
  })

  it('follows later pushes', async () => {
    const source = fakePushedSource<string>()
    const { result } = renderHook(() => usePushedState(source))
    await source.answer('first')
    source.push('second')
    expect(result.current).toBe('second')
    source.push('third')
    expect(result.current).toBe('third')
  })

  it('unsubscribes on unmount and ignores an answer that arrives afterwards', async () => {
    const source = fakePushedSource<string>()
    const { result, unmount } = renderHook(() => usePushedState(source))
    expect(source.listeners).toBe(1)
    unmount()
    expect(source.listeners).toBe(0)
    await source.answer('late')
    expect(result.current).toBeUndefined()
  })
})

describe('usePushedRead', () => {
  it('has not failed while main has yet to answer', () => {
    const source = fakePushedSource<string>()
    const { result } = renderHook(() => usePushedRead(source))
    expect(result.current).toEqual({ value: undefined, failed: false })
  })

  it('reports a failed first read', async () => {
    const source = fakePushedSource<string>()
    const { result } = renderHook(() => usePushedRead(source))
    await source.fail(new Error('ipc down'))
    expect(result.current).toEqual({ value: undefined, failed: true })
  })

  it('recovers when a push arrives after the failed read', async () => {
    const source = fakePushedSource<string>()
    const { result } = renderHook(() => usePushedRead(source))
    await source.fail(new Error('ipc down'))
    source.push('pushed')
    expect(result.current).toEqual({ value: 'pushed', failed: false })
  })

  it('does not report a failure after a push already answered', async () => {
    const source = fakePushedSource<string>()
    const { result } = renderHook(() => usePushedRead(source))
    source.push('pushed')
    await source.fail(new Error('ipc down'))
    expect(result.current).toEqual({ value: 'pushed', failed: false })
  })

  it('retries a rejected first read before reporting a failure', async () => {
    const source = fakePushedSource<string>()
    const { result } = renderHook(() => usePushedRead(source))
    await source.failOnce(new Error('ipc starting'))
    expect(result.current).toEqual({ value: undefined, failed: false })
    await source.answer('answered')
    expect(result.current).toEqual({ value: 'answered', failed: false })
  })

  it('logs the cause when the read keeps failing', async () => {
    const error = new Error('ipc down')
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    const source = fakePushedSource<string>()
    renderHook(() => usePushedRead(source))
    await source.fail(error)
    expect(logged).toHaveBeenCalledWith(expect.any(String), error)
    logged.mockRestore()
  })

  it('stays undefined after a failed read, for a preference to keep its default', async () => {
    const source = fakePushedSource<string>()
    const { result } = renderHook(() => usePushedState(source))
    await source.fail(new Error('ipc down'))
    expect(result.current).toBeUndefined()
  })
})
