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
})
