import { fakePushedSource } from '@renderer/test/pushed-source'
import type { LanguageSnapshot } from '@shared/ipc'
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLocale } from './useLocale'
import { usePreference } from './usePreferences'

describe('useLocale', () => {
  beforeEach(() => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['gl-ES'])
    document.documentElement.lang = 'en'
  })
  afterEach(() => vi.restoreAllMocks())

  function renderLocale() {
    const source = Object.assign(fakePushedSource<LanguageSnapshot>(), {
      save: vi.fn(async (_language: LanguageSnapshot) => {}),
    })
    const { result } = renderHook(() => {
      const language = usePreference(source, null)
      useLocale(language.value)
      return language
    })
    return { source, result }
  }

  it('declares the page in the language the app follows, at launch and when it changes', async () => {
    const { source } = renderLocale()
    expect(document.documentElement).toHaveAttribute('lang', 'gl')

    await source.answer('es')
    expect(document.documentElement).toHaveAttribute('lang', 'es')

    source.push('en')
    expect(document.documentElement).toHaveAttribute('lang', 'en')
  })

  it('follows the system again when set to System default', async () => {
    const { source, result } = renderLocale()
    await source.answer('es')

    await act(async () => result.current.save(null))
    expect(document.documentElement).toHaveAttribute('lang', 'gl')

    source.push(null)
    expect(document.documentElement).toHaveAttribute('lang', 'gl')
  })
})
