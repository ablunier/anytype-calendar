import { fakePushedSource } from '@renderer/test/pushed-source'
import { renderWithI18n } from '@renderer/test/render'
import { screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'

type Sources = Record<string, ReturnType<typeof fakePushedSource<unknown>>>

/** A `window.api` whose every group is a pending pushed source that also accepts saves. */
function stubApi(): Sources {
  const sources: Sources = {}
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  window.api = new Proxy(
    {},
    {
      get(_target, key: string) {
        sources[key] ??= Object.assign(fakePushedSource<unknown>(), { save: vi.fn() })
        return sources[key]
      },
    },
  ) as unknown as typeof window.api
  return sources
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

  it('keeps the app blank rather than recovering when only a preference read fails', async () => {
    const { container } = renderWithI18n(<App />)
    await sources.theme.fail(new Error('ipc down'))
    expect(screen.queryByText('Something went wrong')).toBeNull()
    expect(container.textContent).toBe('')
  })

  it('carries on when a push arrives after the failed read', async () => {
    renderWithI18n(<App />)
    await sources.session.fail(new Error('ipc down'))
    sources.session.push({ phase: 'unauthenticated' })
    expect(screen.queryByText('Something went wrong')).toBeNull()
  })
})
